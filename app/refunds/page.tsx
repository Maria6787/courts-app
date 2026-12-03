"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Wallet } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cancelOrder, getMyBookings, getMyOrders } from "@/lib/bookings";
import { formatIDR } from "@/lib/format";
import type { Booking, Order, RefundStatus } from "@/lib/types";

const REFUND_BADGE: Record<RefundStatus, string> = {
  NONE: "bg-slate-400/20 text-slate-500",
  REQUESTED: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  PROCESSED: "bg-accent-500/20 text-accent-700 dark:text-accent-400",
  FORFEITED: "bg-red-500/15 text-red-600 dark:text-red-400",
};

const REFUND_LABEL: Record<RefundStatus, string> = {
  NONE: "—",
  REQUESTED: "Pending",
  PROCESSED: "Refunded",
  FORFEITED: "Forfeited",
};

export default function RefundsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [b, o] = await Promise.all([
        getMyBookings(user.id),
        getMyOrders(user.id),
      ]);
      setBookings(b);
      setOrders(o);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?redirect=/refunds");
      return;
    }
    void load();
  }, [authLoading, user, router, load]);

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 5000);
  };

  // Bookings that have a refund outcome (requested/processed/forfeited).
  const refundBookings = bookings.filter((b) => b.refundStatus !== "NONE");
  // Active orders can be cancelled → refund; cancelled orders show status.
  const activeOrders = orders.filter((o) => o.status === "PAID");
  const refundOrders = orders.filter((o) => o.status === "CANCELLED");

  const handleCancelOrder = async (o: Order) => {
    if (
      !confirm(
        `Cancel this order and request a full refund of ${formatIDR(o.total)}?`,
      )
    )
      return;
    setBusyId(o.id);
    try {
      await cancelOrder(o);
      notify(`Refund of ${formatIDR(o.total)} requested (simulated).`);
      await load();
    } catch {
      notify("Could not cancel the order.");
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

  const nothing =
    refundBookings.length === 0 &&
    activeOrders.length === 0 &&
    refundOrders.length === 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="mb-1 flex items-center gap-2 text-3xl font-black">
        <RotateCcw className="h-7 w-7 text-brand-500" />
        Refunds
      </h1>
      <p className="mb-8 text-slate-500 dark:text-slate-400">
        Track refunds for cancelled bookings, and cancel equipment orders for a
        refund. Refunds are reviewed and processed by our team (simulated).
      </p>

      {nothing ? (
        <div className="glass rounded-3xl p-12 text-center text-slate-500 dark:text-slate-400">
          Nothing to refund right now.
        </div>
      ) : (
        <div className="space-y-8">
          {/* Booking refunds */}
          {refundBookings.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold">Booking refunds</h2>
              <div className="space-y-3">
                {refundBookings.map((b) => (
                  <div
                    key={b.id}
                    className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5"
                  >
                    <div>
                      <p className="font-semibold">{b.courtName}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {new Date(b.startTime).toLocaleDateString()} ·{" "}
                        {b.slotLabel} · Ref {b.reference}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Paid {formatIDR(b.amountPaid)} · Deposit{" "}
                        {formatIDR(b.deposit)} (non-refundable)
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${REFUND_BADGE[b.refundStatus]}`}
                      >
                        {REFUND_LABEL[b.refundStatus]}
                      </span>
                      {b.refundAmount > 0 && (
                        <p className="mt-1 text-sm font-bold">
                          {formatIDR(b.refundAmount)}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Equipment orders — cancel for refund */}
          {activeOrders.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold">Your equipment orders</h2>
              <div className="space-y-3">
                {activeOrders.map((o) => (
                  <div
                    key={o.id}
                    className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5"
                  >
                    <div>
                      <p className="font-semibold">Order {o.reference}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {o.items
                          .map((i) => `${i.qty ?? 1}× ${i.label}`)
                          .join(", ")}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {new Date(o.createdAt).toLocaleDateString()} ·{" "}
                        {formatIDR(o.total)}
                      </p>
                    </div>
                    <button
                      onClick={() => handleCancelOrder(o)}
                      disabled={busyId === o.id}
                      className="rounded-xl border border-red-300 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:hover:bg-red-950/40"
                    >
                      {busyId === o.id ? "…" : "Cancel & refund"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Order refunds in progress */}
          {refundOrders.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold">Order refunds</h2>
              <div className="space-y-3">
                {refundOrders.map((o) => (
                  <div
                    key={o.id}
                    className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5"
                  >
                    <div>
                      <p className="font-semibold">Order {o.reference}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {o.items
                          .map((i) => `${i.qty ?? 1}× ${i.label}`)
                          .join(", ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${REFUND_BADGE[o.refundStatus]}`}
                      >
                        {REFUND_LABEL[o.refundStatus]}
                      </span>
                      <p className="mt-1 text-sm font-bold">
                        {formatIDR(o.refundAmount)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <div className="mt-8 flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
        <Wallet className="h-4 w-4" />
        See the{" "}
        <Link
          href="/policies"
          className="font-semibold text-brand-600 hover:underline dark:text-brand-400"
        >
          refund policy
        </Link>{" "}
        for how deposits and balances are handled.
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 animate-fade-in rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-2xl dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}
    </div>
  );
}
