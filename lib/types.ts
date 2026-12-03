// Shared client-side types for the static (no-backend) app.

export type SportType = "PADEL" | "BADMINTON";
export type SlotStatus = "AVAILABLE" | "BOOKED" | "WALK_IN_RESERVED";

/** The signed-in user kept in the browser (localStorage-based auth). */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
}

export interface Slot {
  id: string;
  label: string;
  status: SlotStatus;
  startTime: string;
  endTime: string;
}

export interface Court {
  id: string;
  name: string;
  sport: SportType;
  featured: boolean;
  pricePerSlot: number;
  slots: Slot[];
}

export interface Equipment {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  imageUrl: string | null;
  stock: number;
}

export interface CartItem {
  id: string;
  name: string;
  price: number;
  imageUrl: string | null;
  quantity: number;
}

// ─────────────────────────────────────────────────────────────
// Bookings (persisted in Supabase)
// ─────────────────────────────────────────────────────────────

export type BookingStatus =
  | "CONFIRMED" // paid (deposit or full), upcoming
  | "COMPLETED" // customer showed up & played
  | "NO_SHOW" // customer didn't show → deposit forfeited
  | "CANCELLED"; // cancelled by user/admin

/** How the customer chose to pay at checkout. */
export type PaymentType = "DEPOSIT" | "FULL";

/** Refund lifecycle for a cancelled / no-show booking or cancelled order. */
export type RefundStatus =
  | "NONE" // nothing to refund
  | "REQUESTED" // user requested, awaiting admin
  | "PROCESSED" // admin marked refunded (simulated)
  | "FORFEITED"; // no refund due (deposit forfeited)

/** A booking row as stored in Supabase (snake_case columns mapped to camelCase). */
export interface Booking {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  courtId: string;
  courtName: string;
  sport: SportType;
  slotLabel: string;
  bookingDate: string; // ISO date (yyyy-mm-dd) of the session
  startTime: string; // ISO datetime
  reference: string; // e.g. CRT-8F3K
  total: number;
  deposit: number;
  balance: number; // remaining amount above the deposit
  paymentType: PaymentType; // DEPOSIT or FULL
  amountPaid: number; // what's actually been paid so far
  balanceDeadline: string | null; // ISO; when remaining balance is due (deposit option)
  promoCode: string | null;
  status: BookingStatus;
  refundStatus: RefundStatus;
  refundAmount: number;
  createdAt: string;
}

/** A pending booking draft kept in sessionStorage between grid → checkout. */
export interface BookingDraft {
  courtId: string;
  courtName: string;
  sport: SportType;
  slotId: string;
  slotLabel: string;
  bookingDate: string; // yyyy-mm-dd
  startTime: string; // ISO datetime
  pricePerSlot: number;
}

// ─────────────────────────────────────────────────────────────
// Payments / checkout
// ─────────────────────────────────────────────────────────────

export type PaymentMethod = "CARD" | "BANK_TRANSFER" | "EWALLET";

/** What the unified checkout is paying for. */
export type CheckoutKind = "BOOKING" | "ORDER";

/** A line item shown in the order summary / receipt. */
export interface CheckoutLine {
  label: string;
  sublabel?: string;
  amount: number;
  qty?: number;
}

/** A cart order draft handed to checkout via sessionStorage. */
export interface OrderDraft {
  lines: CheckoutLine[];
  total: number;
}

/** A persisted equipment order (Supabase). Can be cancelled → refunded. */
export type OrderStatus = "PAID" | "CANCELLED";

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  reference: string; // e.g. ORD-8F3K
  items: CheckoutLine[]; // stored as JSON
  total: number;
  status: OrderStatus;
  refundStatus: RefundStatus;
  refundAmount: number;
  createdAt: string;
}

/** A completed payment receipt (kept in sessionStorage for the receipt page). */
export interface Receipt {
  kind: CheckoutKind;
  reference: string;
  method: PaymentMethod;
  methodLabel: string;
  lines: CheckoutLine[];
  subtotal: number;
  discount: number;
  total: number;
  amountPaid: number; // deposit or full for bookings; full for orders
  balanceDue: number; // remaining balance for deposit bookings; 0 otherwise
  customerName: string;
  customerEmail: string;
  paidAt: string; // ISO
  // Booking-only extras:
  paymentType?: PaymentType;
  courtName?: string;
  slotLabel?: string;
  bookingDate?: string;
  balanceDeadline?: string | null;
  // "Pay remaining balance" receipts reuse this with kind BOOKING too.
}

/** A simple star review for a court (persisted in Supabase). */
export interface Review {
  id: string;
  courtId: string;
  userId: string;
  userName: string;
  rating: number; // 1–5
  comment: string;
  createdAt: string;
}
