"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarX2, Loader2, Ticket, Wallet } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  cancelBooking,
  expireOverdueBookings,
  getMyBookings,
  payBalance,
} from "@/lib/bookings";
import { formatIDR } from "@/lib/format";
import {
  balanceOf,
  computeCancelRefund,
  isBalanceOverdue,
  POLICY,
} from "@/lib/policy";
import type { Booking, BookingStatus, RefundStatus } from "@/lib/types";

const STATUS_BADGE: Record<BookingStatus, string> = {
  CONFIRMED: "bg-brand-500/15 text-brand-700 dark:text-brand-300",
  COMPLETED: "bg-accent-500/20 text-accent-700 dark:text-accent-400",
  NO_SHOW: "bg-red-500/15 text-red-600 dark:text-red-400",
  CANCELLED: "bg-slate-400/20 text-slate-500 dark:text-slate-400",
};

const STATUS_LABEL: Record<BookingStatus, string> = {
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  NO_SHOW: "No-show",
  CANCELLED: "Cancelled",
};

const REFUND_LABEL: Record<RefundStatus, string> = {
  NONE: "",
  REQUESTED: "Refund pending",
  PROCESSED: "Refunded",
  FORFEITED: "Deposit forfeited",
};

export default function MyBookingsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const mine = await getMyBookings(user.id);
      // Auto-expire deposit bookings whose balance deadline has passed.
      const changed = await expireOverdueBookings(mine);
      setBookings(changed ? await getMyBookings(user.id) : mine);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?redirect=/bookings");
      return;
    }
    void load();
  }, [authLoading, user, router, load]);

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 5000);
  };

  const handleCancel = async (b: Booking) => {
    const result = computeCancelRefund({
      paymentType: b.paymentType,
      amountPaid: b.amountPaid,
      deposit: b.deposit,
      startTime: new Date(b.startTime),
    });
    const msg =
      result.refund > 0
        ? `${result.reason}\n\nYou'll be refunded ${formatIDR(result.refund)} (simulated). Cancel?`
        : `${result.reason}\n\nNo refund will be issued. Cancel anyway?`;
    if (!confirm(msg)) return;

    setBusyId(b.id);
    try {
      const { refund } = await cancelBooking(b);
      notify(
        refund > 0
          ? `Cancelled. ${formatIDR(refund)} refund requested — track it on the Refunds page.`
          : "Cancelled. Deposit forfeited per policy.",
      );
      await load();
    } catch {
      notify("Could not cancel. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const handlePayBalance = async (b: Booking) => {
    const balance = balanceOf(b.total);
    if (!confirm(`Pay the remaining balance of ${formatIDR(balance)} now?`))
      return;
    setBusyId(b.id);
    try {
      await payBalance(b.id);
      notify("Balance paid in full. You're all set!");
      await load();
    } catch {
      notify("Could not process balance payment.");
    } finally {
      setBusyId(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="mb-1 flex items-center gap-2 text-3xl font-black">
        <Ticket className="h-7 w-7 text-brand-500" />
        My Bookings
      </h1>
      <p className="mb-8 text-slate-500 dark:text-slate-400">
        Your upcoming and past court reservations.
      </p>

      {bookings.length === 0 ? (
        <div className="glass flex flex-col items-center gap-3 rounded-3xl p-12 text-center text-slate-500 dark:text-slate-400">
          <CalendarX2 className="h-12 w-12 opacity-40" />
          <p className="font-medium">No bookings yet.</p>
          <Link
            href="/#booking"
            className="brand-gradient mt-2 rounded-xl px-6 py-3 font-semibold text-white shadow-lg transition hover:opacity-90"
          >
            Book a court
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => {
            const upcoming = new Date(b.startTime).getTime() > Date.now();
            const cancellable = b.status === "CONFIRMED" && upcoming;
            const needsBalance =
              b.status === "CONFIRMED" &&
              b.paymentType === "DEPOSIT" &&
              upcoming;
            const overdue =
              needsBalance && isBalanceOverdue(new Date(b.startTime));

            return (
              <div
                key={b.id}
                className="glass flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{b.courtName}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[b.status]}`}
                    >
                      {STATUS_LABEL[b.status]}
                    </span>
                    {b.status === "CONFIRMED" && (
                      <span className="rounded-full bg-slate-200/60 px-2.5 py-0.5 text-xs font-medium dark:bg-slate-800">
                        {b.paymentType === "FULL"
                          ? "Paid in full"
                          : "Deposit paid"}
                      </span>
                    )}
                    {b.refundStatus !== "NONE" && (
                      <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                        {REFUND_LABEL[b.refundStatus]}
                        {b.refundAmount > 0
                          ? ` · ${formatIDR(b.refundAmount)}`
                          : ""}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    {new Date(b.startTime).toLocaleDateString("en-US", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    · {b.slotLabel}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Ref {b.reference} · Paid {formatIDR(b.amountPaid)}
                    {b.paymentType === "DEPOSIT" && b.status === "CONFIRMED"
                      ? ` · Balance ${formatIDR(balanceOf(b.total))}`
                      : ""}
                  </p>
                  {overdue && (
                    <p className="mt-1 text-xs font-medium text-red-500">
                      Balance overdue — this booking will be released and the
                      deposit forfeited.
                    </p>
                  )}
                </div>

                <div className="flex gap-2">
                  {needsBalance && (
                    <button
                      onClick={() => handlePayBalance(b)}
                      disabled={busyId === b.id}
                      className="brand-gradient flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow transition hover:opacity-90 disabled:opacity-50"
                    >
                      <Wallet className="h-4 w-4" />
                      Pay balance
                    </button>
                  )}
                  {cancellable && (
                    <button
                      onClick={() => handleCancel(b)}
                      disabled={busyId === b.id}
                      className="rounded-xl border border-red-300 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:hover:bg-red-950/40"
                    >
                      {busyId === b.id ? "…" : "Cancel"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 animate-fade-in rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-2xl dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}
    </div>
  );
}
