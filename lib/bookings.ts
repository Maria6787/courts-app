// ─────────────────────────────────────────────────────────────────────────────
// Data layer — all Supabase reads/writes for bookings, orders & reviews.
//
// Row-Level Security (set up via SUPABASE_SETUP.sql) ensures a user can only
// see/modify their own records, while the admin can see all.
// ─────────────────────────────────────────────────────────────────────────────

import { supabase } from "./supabase";
import type {
  Booking,
  BookingDraft,
  BookingStatus,
  CheckoutLine,
  Order,
  PaymentType,
  RefundStatus,
  Review,
} from "./types";
import {
  balanceDeadline,
  balanceOf,
  computeCancelRefund,
  computeNoShowRefund,
  depositOf,
} from "./policy";

// ── Bookings ──────────────────────────────────────────────────────────────

function rowToBooking(r: Record<string, unknown>): Booking {
  return {
    id: r.id as string,
    userId: r.user_id as string,
    customerName: r.customer_name as string,
    customerEmail: r.customer_email as string,
    courtId: r.court_id as string,
    courtName: r.court_name as string,
    sport: r.sport as Booking["sport"],
    slotLabel: r.slot_label as string,
    bookingDate: r.booking_date as string,
    startTime: r.start_time as string,
    reference: r.reference as string,
    total: r.total as number,
    deposit: r.deposit as number,
    balance: r.balance as number,
    paymentType: (r.payment_type as PaymentType) ?? "DEPOSIT",
    amountPaid: (r.amount_paid as number) ?? (r.deposit as number),
    balanceDeadline: (r.balance_deadline as string | null) ?? null,
    promoCode: (r.promo_code as string | null) ?? null,
    status: r.status as BookingStatus,
    refundStatus: (r.refund_status as RefundStatus) ?? "NONE",
    refundAmount: (r.refund_amount as number) ?? 0,
    createdAt: r.created_at as string,
  };
}

function makeRef(prefix: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 4; i++)
    s += chars[Math.floor(Math.random() * chars.length)];
  return `${prefix}-${s}`;
}

export const makeReference = () => makeRef("CRT");

export async function getMyBookings(userId: string): Promise<Booking[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("user_id", userId)
    .order("start_time", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(rowToBooking);
}

export async function getAllBookings(): Promise<Booking[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select("*")
    .order("start_time", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(rowToBooking);
}

/** Taken slots for a date → Set of `${courtId}|${slotLabel}` (excludes cancelled). */
export async function getTakenSlots(date: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("bookings")
    .select("court_id, slot_label, status")
    .eq("booking_date", date)
    .neq("status", "CANCELLED");
  if (error) throw new Error(error.message);
  const set = new Set<string>();
  for (const r of data ?? []) set.add(`${r.court_id}|${r.slot_label}`);
  return set;
}

export interface CreateBookingInput {
  userId: string;
  customerName: string;
  customerEmail: string;
  draft: BookingDraft;
  total: number;
  promoCode: string | null;
  paymentType: PaymentType;
}

/**
 * Create a booking AFTER (simulated) payment confirms. The unique DB index on
 * (court_id, booking_date, slot_label) for active bookings is the atomic
 * backstop against double-booking the same slot.
 */
export async function createBooking(
  input: CreateBookingInput,
): Promise<Booking> {
  const reference = makeReference();
  const deposit = depositOf(input.total);
  const balance = balanceOf(input.total);
  const isFull = input.paymentType === "FULL";

  const amountPaid = isFull ? input.total : deposit;
  // Deposit option still owes the balance → set an online payment deadline.
  const deadline = isFull
    ? null
    : balanceDeadline(new Date(input.draft.startTime)).toISOString();

  const { data, error } = await supabase
    .from("bookings")
    .insert({
      user_id: input.userId,
      customer_name: input.customerName,
      customer_email: input.customerEmail,
      court_id: input.draft.courtId,
      court_name: input.draft.courtName,
      sport: input.draft.sport,
      slot_label: input.draft.slotLabel,
      booking_date: input.draft.bookingDate,
      start_time: input.draft.startTime,
      reference,
      total: input.total,
      deposit,
      balance,
      payment_type: input.paymentType,
      amount_paid: amountPaid,
      balance_deadline: deadline,
      promo_code: input.promoCode,
      status: "CONFIRMED",
      refund_status: "NONE",
      refund_amount: 0,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("Slot already reserved! Please pick another time slot.");
    }
    throw new Error(error.message);
  }
  return rowToBooking(data);
}

/** Pay the remaining balance online for a DEPOSIT booking → becomes FULL. */
export async function payBalance(bookingId: string): Promise<void> {
  // Fetch to know the total (RLS ensures it's the user's own row).
  const { data, error } = await supabase
    .from("bookings")
    .select("total")
    .eq("id", bookingId)
    .single();
  if (error) throw new Error(error.message);

  const { error: upErr } = await supabase
    .from("bookings")
    .update({
      payment_type: "FULL",
      amount_paid: data.total,
      balance_deadline: null,
    })
    .eq("id", bookingId);
  if (upErr) throw new Error(upErr.message);
}

/**
 * Cancel a booking, applying the refund matrix. Returns the computed refund so
 * the UI can tell the user exactly what happens.
 */
export async function cancelBooking(b: Booking): Promise<{ refund: number }> {
  const result = computeCancelRefund({
    paymentType: b.paymentType,
    amountPaid: b.amountPaid,
    deposit: b.deposit,
    startTime: new Date(b.startTime),
  });

  const refundStatus: RefundStatus =
    result.refund > 0 ? "REQUESTED" : "FORFEITED";

  const { error } = await supabase
    .from("bookings")
    .update({
      status: "CANCELLED",
      refund_status: refundStatus,
      refund_amount: result.refund,
    })
    .eq("id", b.id);
  if (error) throw new Error(error.message);
  return { refund: result.refund };
}

/** Admin: mark completed. */
export async function markCompleted(id: string): Promise<void> {
  const { error } = await supabase
    .from("bookings")
    .update({ status: "COMPLETED" })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Admin: mark no-show → forfeit deposit, refund anything above it. */
export async function markNoShow(b: Booking): Promise<void> {
  const result = computeNoShowRefund({
    amountPaid: b.amountPaid,
    deposit: b.deposit,
  });
  const refundStatus: RefundStatus =
    result.refund > 0 ? "REQUESTED" : "FORFEITED";
  const { error } = await supabase
    .from("bookings")
    .update({
      status: "NO_SHOW",
      refund_status: refundStatus,
      refund_amount: result.refund,
    })
    .eq("id", b.id);
  if (error) throw new Error(error.message);
}

/** Expire deposit bookings whose balance wasn't paid by the deadline. */
export async function expireOverdueBookings(
  bookings: Booking[],
): Promise<boolean> {
  const now = Date.now();
  const overdue = bookings.filter(
    (b) =>
      b.status === "CONFIRMED" &&
      b.paymentType === "DEPOSIT" &&
      b.balanceDeadline &&
      new Date(b.balanceDeadline).getTime() < now,
  );
  if (overdue.length === 0) return false;
  // Deposit forfeited on expiry.
  await Promise.all(
    overdue.map((b) =>
      supabase
        .from("bookings")
        .update({
          status: "CANCELLED",
          refund_status: "FORFEITED",
          refund_amount: 0,
        })
        .eq("id", b.id),
    ),
  );
  return true;
}

/** Admin: mark a refund as processed (simulated payout). */
export async function processBookingRefund(id: string): Promise<void> {
  const { error } = await supabase
    .from("bookings")
    .update({ refund_status: "PROCESSED" })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Admin: delete ALL bookings (frees storage). RLS restricts this to admin. */
export async function clearAllBookings(): Promise<void> {
  const { error } = await supabase
    .from("bookings")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");
  if (error) throw new Error(error.message);
}

// ── Orders (equipment) ──────────────────────────────────────────────────────

function rowToOrder(r: Record<string, unknown>): Order {
  return {
    id: r.id as string,
    userId: r.user_id as string,
    customerName: r.customer_name as string,
    customerEmail: r.customer_email as string,
    reference: r.reference as string,
    items: (r.items as CheckoutLine[]) ?? [],
    total: r.total as number,
    status: r.status as Order["status"],
    refundStatus: (r.refund_status as RefundStatus) ?? "NONE",
    refundAmount: (r.refund_amount as number) ?? 0,
    createdAt: r.created_at as string,
  };
}

export async function createOrder(input: {
  userId: string;
  customerName: string;
  customerEmail: string;
  items: CheckoutLine[];
  total: number;
}): Promise<Order> {
  const reference = makeRef("ORD");
  const { data, error } = await supabase
    .from("orders")
    .insert({
      user_id: input.userId,
      customer_name: input.customerName,
      customer_email: input.customerEmail,
      reference,
      items: input.items,
      total: input.total,
      status: "PAID",
      refund_status: "NONE",
      refund_amount: 0,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return rowToOrder(data);
}

export async function getMyOrders(userId: string): Promise<Order[]> {
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(rowToOrder);
}

export async function getAllOrders(): Promise<Order[]> {
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(rowToOrder);
}

/** Cancel an equipment order → full refund (goes to the refund page). */
export async function cancelOrder(o: Order): Promise<void> {
  const { error } = await supabase
    .from("orders")
    .update({
      status: "CANCELLED",
      refund_status: "REQUESTED",
      refund_amount: o.total,
    })
    .eq("id", o.id);
  if (error) throw new Error(error.message);
}

export async function processOrderRefund(id: string): Promise<void> {
  const { error } = await supabase
    .from("orders")
    .update({ refund_status: "PROCESSED" })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

// ── Reviews ───────────────────────────────────────────────────────────────

function rowToReview(r: Record<string, unknown>): Review {
  return {
    id: r.id as string,
    courtId: r.court_id as string,
    userId: r.user_id as string,
    userName: r.user_name as string,
    rating: r.rating as number,
    comment: r.comment as string,
    createdAt: r.created_at as string,
  };
}

export async function getReviews(courtId?: string): Promise<Review[]> {
  let q = supabase
    .from("reviews")
    .select("*")
    .order("created_at", { ascending: false });
  if (courtId) q = q.eq("court_id", courtId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []).map(rowToReview);
}

export async function addReview(input: {
  courtId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
}): Promise<Review> {
  const { data, error } = await supabase
    .from("reviews")
    .insert({
      court_id: input.courtId,
      user_id: input.userId,
      user_name: input.userName,
      rating: input.rating,
      comment: input.comment,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return rowToReview(data);
}
