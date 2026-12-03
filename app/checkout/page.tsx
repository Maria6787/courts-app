"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Loader2, ShoppingBag, Tag } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import {
  clearDraft,
  clearOrderDraft,
  loadDraft,
  loadOrderDraft,
  saveReceipt,
} from "@/lib/draft";
import { createBooking, createOrder } from "@/lib/bookings";
import { formatIDR } from "@/lib/format";
import {
  balanceOf,
  depositOf,
  POLICY,
  PROMO_CODES,
  validateBookingWindow,
} from "@/lib/policy";
import { METHOD_LABEL, PaymentMethods } from "@/components/PaymentMethods";
import type {
  BookingDraft,
  CheckoutLine,
  OrderDraft,
  PaymentMethod,
  PaymentType,
  Receipt,
} from "@/lib/types";

function CheckoutInner() {
  const { user, loading: authLoading } = useAuth();
  const { clear: clearCart } = useCart();
  const router = useRouter();

  const [booking, setBooking] = useState<BookingDraft | null>(null);
  const [order, setOrder] = useState<OrderDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Promo + terms (booking only).
  const [promoInput, setPromoInput] = useState("");
  const [promoApplied, setPromoApplied] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);

  // Booking payment choice: 50% deposit now, or 100% in full now.
  const [paymentType, setPaymentType] = useState<PaymentType>("DEPOSIT");

  // Resolve what we're paying for + guard access.
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?redirect=/checkout");
      return;
    }
    const b = loadDraft();
    const o = loadOrderDraft();
    if (!b && !o) {
      router.replace("/");
      return;
    }
    if (b) {
      const windowError = validateBookingWindow(new Date(b.startTime));
      if (windowError) setError(windowError);
      setBooking(b);
    } else {
      setOrder(o);
    }
    setReady(true);
  }, [authLoading, user, router]);

  const isBooking = !!booking;

  const subtotal = booking?.pricePerSlot ?? order?.total ?? 0;

  const discount = useMemo(() => {
    if (!isBooking || !promoApplied) return 0;
    const p = PROMO_CODES[promoApplied];
    return p ? Math.round((subtotal * p.percentOff) / 100) : 0;
  }, [isBooking, promoApplied, subtotal]);

  const total = subtotal - discount;
  const deposit = depositOf(total);
  // Bookings: pay deposit (50%) or full (100%) now. Orders: always full.
  const amountNow = isBooking
    ? paymentType === "FULL"
      ? total
      : deposit
    : total;
  // Remaining balance to pay later (deposit option only).
  const balance = isBooking && paymentType === "DEPOSIT" ? balanceOf(total) : 0;

  const lines: CheckoutLine[] = useMemo(() => {
    if (booking) {
      return [
        {
          label: booking.courtName,
          sublabel: `${booking.sport === "PADEL" ? "Padel" : "Badminton"} · ${booking.slotLabel}`,
          amount: booking.pricePerSlot,
        },
      ];
    }
    return order?.lines ?? [];
  }, [booking, order]);

  const applyPromo = () => {
    setPromoError(null);
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    if (!PROMO_CODES[code]) {
      setPromoError("Invalid promo code.");
      return;
    }
    setPromoApplied(code);
  };

  const handlePaid = async (method: PaymentMethod) => {
    if (!user) return;
    let reference: string;

    try {
      if (booking) {
        // Persist the booking only AFTER payment confirms (payment-gated).
        const created = await createBooking({
          userId: user.id,
          customerName: user.name,
          customerEmail: user.email,
          draft: booking,
          total,
          promoCode: promoApplied,
          paymentType,
        });
        reference = created.reference;
      } else {
        // Persist the equipment order so it can be refunded later.
        const created = await createOrder({
          userId: user.id,
          customerName: user.name,
          customerEmail: user.email,
          items: lines,
          total,
        });
        reference = created.reference;
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not complete payment. Please try again.",
      );
      return;
    }

    const receipt: Receipt = {
      kind: isBooking ? "BOOKING" : "ORDER",
      reference,
      method,
      methodLabel: METHOD_LABEL[method],
      lines,
      subtotal,
      discount,
      total,
      amountPaid: amountNow,
      balanceDue: balance,
      customerName: user.name,
      customerEmail: user.email,
      paidAt: new Date().toISOString(),
      paymentType: isBooking ? paymentType : undefined,
      courtName: booking?.courtName,
      slotLabel: booking?.slotLabel,
      bookingDate: booking?.startTime,
    };
    saveReceipt(receipt);

    // Clean up drafts/cart.
    if (booking) clearDraft();
    else {
      clearOrderDraft();
      clearCart();
    }

    router.push("/checkout/receipt");
  };

  if (!ready) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const canPay = isBooking ? agree && !error : true;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="mb-1 text-3xl font-black">Checkout</h1>
      <p className="mb-8 text-slate-500 dark:text-slate-400">
        {isBooking
          ? "Choose how much to pay now, then pick a payment method."
          : "Choose a payment method to complete your order."}
      </p>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Payment */}
        <div className="glass rounded-3xl p-6 lg:col-span-3">
          <h2 className="mb-4 text-lg font-bold">Payment method</h2>

          {error && (
            <div className="mb-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Payment-type choice (booking only) */}
          {isBooking && (
            <div className="mb-5">
              <label className="mb-2 block text-sm font-medium">
                How would you like to pay?
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentType("DEPOSIT")}
                  className={`rounded-2xl border p-3 text-left transition ${
                    paymentType === "DEPOSIT"
                      ? "border-brand-500 bg-brand-500/10 ring-2 ring-brand-500/30"
                      : "border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="block text-sm font-bold">
                    Pay {Math.round(POLICY.DEPOSIT_RATE * 100)}% deposit
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                    {formatIDR(deposit)} now · pay the rest online up to{" "}
                    {POLICY.FREE_CANCEL_HOURS}h before, or the deposit is
                    forfeited.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType("FULL")}
                  className={`rounded-2xl border p-3 text-left transition ${
                    paymentType === "FULL"
                      ? "border-brand-500 bg-brand-500/10 ring-2 ring-brand-500/30"
                      : "border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  }`}
                >
                  <span className="block text-sm font-bold">Pay in full</span>
                  <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                    {formatIDR(total)} now · cancel anytime and the balance
                    above the deposit is refunded.
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Promo + terms only for bookings */}
          {isBooking && (
            <div className="mb-5 space-y-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Promo code
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="e.g. MABAR10"
                      className="w-full rounded-xl border border-slate-300 bg-white/70 py-2.5 pl-10 pr-4 uppercase outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:border-slate-700 dark:bg-slate-900/70"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={applyPromo}
                    className="rounded-xl border border-slate-300 px-4 text-sm font-medium transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    Apply
                  </button>
                </div>
                {promoError && (
                  <p className="mt-1 text-xs text-red-500">{promoError}</p>
                )}
                {promoApplied && (
                  <p className="mt-1 text-xs text-accent-600">
                    Applied {promoApplied} — {PROMO_CODES[promoApplied].label} (
                    {PROMO_CODES[promoApplied].percentOff}% off)
                  </p>
                )}
              </div>

              <label className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300"
                />
                <span>
                  I agree to the{" "}
                  <Link
                    href="/policies"
                    target="_blank"
                    className="font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    deposit &amp; cancellation policy
                  </Link>
                  .
                </span>
              </label>
            </div>
          )}

          <PaymentMethods
            amount={amountNow}
            disabled={!canPay}
            onPaid={handlePaid}
          />
        </div>

        {/* Order summary */}
        <aside className="glass h-fit rounded-3xl p-6 lg:col-span-2">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold">
            {isBooking ? (
              <CalendarClock className="h-5 w-5 text-brand-500" />
            ) : (
              <ShoppingBag className="h-5 w-5 text-brand-500" />
            )}
            {isBooking ? "Booking summary" : "Order summary"}
          </h2>

          <ul className="space-y-2 text-sm">
            {lines.map((l, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span>
                  <span className="font-medium">
                    {l.qty ? `${l.qty}× ` : ""}
                    {l.label}
                  </span>
                  {l.sublabel && (
                    <span className="block text-xs text-slate-400">
                      {l.sublabel}
                    </span>
                  )}
                </span>
                <span className="whitespace-nowrap">
                  {formatIDR(l.amount * (l.qty ?? 1))}
                </span>
              </li>
            ))}
          </ul>

          <hr className="my-4 border-slate-200 dark:border-slate-800" />

          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500 dark:text-slate-400">Subtotal</dt>
              <dd>{formatIDR(subtotal)}</dd>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-accent-600">
                <dt>Discount</dt>
                <dd>−{formatIDR(discount)}</dd>
              </div>
            )}
            <div className="flex justify-between font-bold">
              <dt>Total</dt>
              <dd>{formatIDR(total)}</dd>
            </div>
          </dl>

          <div className="mt-4 space-y-2 rounded-2xl bg-brand-500/10 p-4 text-sm">
            <div className="flex justify-between font-bold text-brand-700 dark:text-brand-300">
              <span>
                {isBooking
                  ? paymentType === "FULL"
                    ? "Paying in full now"
                    : `Deposit due now (${Math.round(POLICY.DEPOSIT_RATE * 100)}%)`
                  : "Amount due now"}
              </span>
              <span>{formatIDR(amountNow)}</span>
            </div>
            {isBooking && paymentType === "DEPOSIT" && (
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Balance due later (online)</span>
                <span>{formatIDR(balance)}</span>
              </div>
            )}
          </div>

          {isBooking && (
            <p className="mt-4 text-xs leading-relaxed text-slate-400">
              {paymentType === "DEPOSIT"
                ? `Pay the remaining balance online up to ${POLICY.FREE_CANCEL_HOURS}h before start, or the deposit is forfeited. The deposit is non-refundable within ${POLICY.FREE_CANCEL_HOURS}h of start.`
                : `The ${Math.round(POLICY.DEPOSIT_RATE * 100)}% deposit is non-refundable on cancellation; anything above it is refunded.`}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-slate-400">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      }
    >
      <CheckoutInner />
    </Suspense>
  );
}
