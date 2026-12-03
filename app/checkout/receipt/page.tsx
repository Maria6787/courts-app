"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Dumbbell, Loader2, Mail, Printer } from "lucide-react";
import { loadReceipt } from "@/lib/draft";
import { formatIDR } from "@/lib/format";
import type { Receipt } from "@/lib/types";

export default function ReceiptPage() {
  const router = useRouter();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const r = loadReceipt();
    if (!r) {
      router.replace("/");
      return;
    }
    setReceipt(r);
    setReady(true);
  }, [router]);

  if (!ready || !receipt) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const isBooking = receipt.kind === "BOOKING";
  const paidAt = new Date(receipt.paidAt);

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      {/* Success banner */}
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-accent-500/20">
          <CheckCircle2 className="h-12 w-12 text-accent-600" />
        </div>
        <h1 className="text-3xl font-black">Payment Successful</h1>
        <p className="mt-1 text-slate-500 dark:text-slate-400">
          {isBooking
            ? "Your court is booked. See you on court! 🎾"
            : "Your order is confirmed. Ready for pickup at the counter. 🛍️"}
        </p>
      </div>

      {/* Receipt card */}
      <div
        id="receipt"
        className="glass overflow-hidden rounded-3xl print:border print:shadow-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-dashed border-slate-300 px-6 py-5 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <span className="brand-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <Dumbbell className="h-5 w-5" />
            </span>
            <div>
              <p className="font-black">Courts</p>
              <p className="text-xs text-slate-400">
                Sewa Lapangan & Sport Store
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide text-slate-400">
              Receipt
            </p>
            <p className="font-mono font-bold">{receipt.reference}</p>
          </div>
        </div>

        {/* Meta */}
        <div className="grid grid-cols-2 gap-2 px-6 py-4 text-sm">
          <Meta label="Date">
            {paidAt.toLocaleDateString()}{" "}
            {paidAt.toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Meta>
          <Meta label="Method">{receipt.methodLabel}</Meta>
          <Meta label="Billed to">{receipt.customerName}</Meta>
          <Meta label="Email">{receipt.customerEmail}</Meta>
        </div>

        <hr className="border-dashed border-slate-300 dark:border-slate-700" />

        {/* Line items */}
        <div className="px-6 py-4">
          <ul className="space-y-2 text-sm">
            {receipt.lines.map((l, i) => (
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
        </div>

        <hr className="border-dashed border-slate-300 dark:border-slate-700" />

        {/* Totals */}
        <div className="space-y-2 px-6 py-4 text-sm">
          <Row label="Subtotal" value={formatIDR(receipt.subtotal)} />
          {receipt.discount > 0 && (
            <Row
              label="Discount"
              value={`−${formatIDR(receipt.discount)}`}
              accent
            />
          )}
          <Row label="Total" value={formatIDR(receipt.total)} bold />
          <div className="mt-2 rounded-xl bg-accent-500/10 px-3 py-2">
            <Row
              label={
                !isBooking
                  ? "Amount paid"
                  : receipt.paymentType === "FULL"
                    ? "Paid in full"
                    : "Deposit paid"
              }
              value={formatIDR(receipt.amountPaid)}
              bold
            />
            {isBooking && receipt.balanceDue > 0 && (
              <Row
                label="Balance due online"
                value={formatIDR(receipt.balanceDue)}
              />
            )}
          </div>
        </div>

        <div className="border-t border-dashed border-slate-300 px-6 py-4 text-center text-xs text-slate-400 dark:border-slate-700">
          Thank you! This is a simulated receipt — no real payment was
          processed.
        </div>
      </div>

      {/* Email note + actions */}
      <div className="mt-5 flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
        <Mail className="h-4 w-4" />A copy of this receipt has been emailed to
        you (simulated).
      </div>

      <div className="mt-5 flex flex-wrap justify-center gap-3 print:hidden">
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-xl border border-slate-300 px-5 py-3 font-semibold transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <Printer className="h-4 w-4" />
          Print / Save PDF
        </button>
        {isBooking ? (
          <Link
            href="/bookings"
            className="brand-gradient rounded-xl px-6 py-3 font-semibold text-white shadow-lg transition hover:opacity-90"
          >
            View my bookings
          </Link>
        ) : (
          <Link
            href="/#store"
            className="brand-gradient rounded-xl px-6 py-3 font-semibold text-white shadow-lg transition hover:opacity-90"
          >
            Continue shopping
          </Link>
        )}
      </div>
    </div>
  );
}

function Meta({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="font-medium">{children}</p>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  accent,
}: {
  label: string;
  value: string;
  bold?: boolean;
  accent?: boolean;
}) {
  return (
    <div
      className={`flex justify-between ${bold ? "font-bold" : ""} ${
        accent ? "text-accent-600" : ""
      }`}
    >
      <span className={bold ? "" : "text-slate-500 dark:text-slate-400"}>
        {label}
      </span>
      <span>{value}</span>
    </div>
  );
}
