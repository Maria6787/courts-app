"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  UserX,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  clearAllBookings,
  getAllBookings,
  getAllOrders,
  markCompleted,
  markNoShow,
  processBookingRefund,
  processOrderRefund,
} from "@/lib/bookings";
import { formatIDR } from "@/lib/format";
import type { Booking, BookingStatus, Order } from "@/lib/types";

const STATUS_BADGE: Record<BookingStatus, string> = {
  CONFIRMED: "bg-brand-500/15 text-brand-700 dark:text-brand-300",
  COMPLETED: "bg-accent-500/20 text-accent-700 dark:text-accent-400",
  NO_SHOW: "bg-red-500/15 text-red-600 dark:text-red-400",
  CANCELLED: "bg-slate-400/20 text-slate-500 dark:text-slate-400",
};

export default function AdminPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const router = useRouter();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [b, o] = await Promise.all([getAllBookings(), getAllOrders()]);
      setBookings(b);
      setOrders(o);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !isAdmin) {
      router.replace("/");
      return;
    }
    void load();
  }, [authLoading, user, isAdmin, router, load]);

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 4000);
  };

  const run = async (fn: () => Promise<void>, id: string, msg: string) => {
    setBusyId(id);
    try {
      await fn();
      await load();
      notify(msg);
    } catch {
      notify("Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    if (
      !confirm(
        "Delete ALL bookings permanently? This frees database storage and cannot be undone.",
      )
    )
      return;
    try {
      await clearAllBookings();
      await load();
      notify("All bookings cleared.");
    } catch {
      notify("Could not clear bookings.");
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  // Analytics.
  const revenueCollected = bookings
    .filter((b) => b.status !== "CANCELLED")
    .reduce((sum, b) => sum + b.amountPaid, 0);
  const noShowCount = bookings.filter((b) => b.status === "NO_SHOW").length;
  const activeCount = bookings.filter((b) => b.status === "CONFIRMED").length;
  const total = bookings.length;
  const noShowRate = total ? Math.round((noShowCount / total) * 100) : 0;

  // Store analytics.
  const storeRevenue = orders
    .filter((o) => o.status !== "CANCELLED")
    .reduce((sum, o) => sum + o.total, 0);
  const totalOrders = orders.length;

  // Refunds awaiting processing.
  const pendingBookingRefunds = bookings.filter(
    (b) => b.refundStatus === "REQUESTED",
  );
  const pendingOrderRefunds = orders.filter(
    (o) => o.refundStatus === "REQUESTED",
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-black">
            <ShieldAlert className="h-7 w-7 text-brand-500" />
            Admin Dashboard
          </h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            Manage bookings, attendance, refunds, and analytics.
          </p>
        </div>
        <button
          onClick={handleClearAll}
          className="flex items-center gap-2 rounded-xl border border-red-300 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/40"
        >
          <Trash2 className="h-4 w-4" />
          Clear all bookings
        </button>
      </div>

      {/* Analytics */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total bookings" value={String(total)} icon={BarChart3} />
        <Stat label="Active (upcoming)" value={String(activeCount)} />
        <Stat label="Revenue collected" value={formatIDR(revenueCollected)} />
        <Stat label="No-show rate" value={`${noShowRate}%`} />
        <Stat label="Store orders" value={String(totalOrders)} />
        <Stat label="Store revenue" value={formatIDR(storeRevenue)} />
      </div>

      {/* Refunds to process */}
      {(pendingBookingRefunds.length > 0 || pendingOrderRefunds.length > 0) && (
        <div className="glass mb-8 rounded-3xl p-5">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <RotateCcw className="h-5 w-5 text-amber-500" />
            Refunds to process (
            {pendingBookingRefunds.length + pendingOrderRefunds.length})
          </h2>
          <div className="space-y-2">
            {pendingBookingRefunds.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-sm dark:border-slate-800"
              >
                <span>
                  <span className="font-mono text-xs">{b.reference}</span> ·{" "}
                  {b.customerName} · {b.courtName} —{" "}
                  <span className="font-semibold">
                    {formatIDR(b.refundAmount)}
                  </span>
                </span>
                <button
                  onClick={() =>
                    run(
                      () => processBookingRefund(b.id),
                      b.id,
                      "Refund marked as processed.",
                    )
                  }
                  disabled={busyId === b.id}
                  className="rounded-lg bg-accent-500 px-3 py-1.5 text-xs font-semibold text-slate-900 transition hover:bg-accent-600 disabled:opacity-50"
                >
                  Mark refunded
                </button>
              </div>
            ))}
            {pendingOrderRefunds.map((o) => (
              <div
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-sm dark:border-slate-800"
              >
                <span>
                  <span className="font-mono text-xs">{o.reference}</span> ·{" "}
                  {o.customerName} · Equipment order —{" "}
                  <span className="font-semibold">
                    {formatIDR(o.refundAmount)}
                  </span>
                </span>
                <button
                  onClick={() =>
                    run(
                      () => processOrderRefund(o.id),
                      o.id,
                      "Order refund marked as processed.",
                    )
                  }
                  disabled={busyId === o.id}
                  className="rounded-lg bg-accent-500 px-3 py-1.5 text-xs font-semibold text-slate-900 transition hover:bg-accent-600 disabled:opacity-50"
                >
                  Mark refunded
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bookings table */}
      {bookings.length === 0 ? (
        <div className="glass rounded-3xl p-12 text-center text-slate-500 dark:text-slate-400">
          No bookings yet.
        </div>
      ) : (
        <div className="glass overflow-x-auto rounded-3xl">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Ref</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Court</th>
                <th className="px-5 py-3">Date / Time</th>
                <th className="px-5 py-3">Paid</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr
                  key={b.id}
                  className="border-b border-slate-100 last:border-0 dark:border-slate-800/60"
                >
                  <td className="px-5 py-3 font-mono text-xs">{b.reference}</td>
                  <td className="px-5 py-3">
                    <div className="font-medium">{b.customerName}</div>
                    <div className="text-xs text-slate-400">
                      {b.customerEmail}
                    </div>
                  </td>
                  <td className="px-5 py-3">{b.courtName}</td>
                  <td className="px-5 py-3">
                    {new Date(b.startTime).toLocaleDateString("en-US", {
                      day: "numeric",
                      month: "short",
                    })}{" "}
                    · {b.slotLabel}
                  </td>
                  <td className="px-5 py-3">
                    {formatIDR(b.amountPaid)}
                    <span className="block text-xs text-slate-400">
                      {b.paymentType === "FULL" ? "full" : "deposit"}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[b.status]}`}
                    >
                      {b.status.replace("_", "-")}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() =>
                          run(
                            () => markCompleted(b.id),
                            b.id,
                            "Marked completed.",
                          )
                        }
                        disabled={busyId === b.id || b.status !== "CONFIRMED"}
                        title="Mark completed"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 transition hover:bg-accent-500/10 disabled:opacity-40 dark:border-slate-700"
                      >
                        <CheckCircle2 className="h-4 w-4 text-accent-600" />
                      </button>
                      <button
                        onClick={() =>
                          run(
                            () => markNoShow(b),
                            b.id,
                            "Marked no-show — deposit forfeited.",
                          )
                        }
                        disabled={busyId === b.id || b.status !== "CONFIRMED"}
                        title="Mark no-show (forfeit deposit)"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 transition hover:bg-red-500/10 disabled:opacity-40 dark:border-slate-700"
                      >
                        <UserX className="h-4 w-4 text-red-500" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Equipment orders table */}
      <h2 className="mb-3 mt-10 flex items-center gap-2 text-lg font-bold">
        <ShoppingBag className="h-5 w-5 text-accent-500" />
        Equipment Orders
      </h2>
      {orders.length === 0 ? (
        <div className="glass rounded-3xl p-12 text-center text-slate-500 dark:text-slate-400">
          No equipment orders yet.
        </div>
      ) : (
        <div className="glass overflow-x-auto rounded-3xl">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Ref</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Items</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr
                  key={o.id}
                  className="border-b border-slate-100 last:border-0 dark:border-slate-800/60"
                >
                  <td className="px-5 py-3 font-mono text-xs">{o.reference}</td>
                  <td className="px-5 py-3">
                    <div className="font-medium">{o.customerName}</div>
                    <div className="text-xs text-slate-400">
                      {o.customerEmail}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    {o.items.map((i) => `${i.qty ?? 1}× ${i.label}`).join(", ")}
                  </td>
                  <td className="px-5 py-3">
                    {new Date(o.createdAt).toLocaleDateString("en-US", {
                      day: "numeric",
                      month: "short",
                    })}
                  </td>
                  <td className="px-5 py-3">{formatIDR(o.total)}</td>
                  <td className="px-5 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        o.status === "CANCELLED"
                          ? "bg-slate-400/20 text-slate-500 dark:text-slate-400"
                          : "bg-accent-500/20 text-accent-700 dark:text-accent-400"
                      }`}
                    >
                      {o.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: typeof BarChart3;
}) {
  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
        {Icon && <Icon className="h-4 w-4" />}
        <span className="text-sm">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-black">{value}</p>
    </div>
  );
}
