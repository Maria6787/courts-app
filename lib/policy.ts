// ─────────────────────────────────────────────────────────────────────────────
// Booking policy — single source of truth for all booking rules.
//
// Changing a number here updates it everywhere (checkout, policies page, admin,
// rule enforcement). Keep business rules in this one file.
// ─────────────────────────────────────────────────────────────────────────────

export const POLICY = {
  /** Fraction of the total paid online now as a deposit (0.5 = 50%). */
  DEPOSIT_RATE: 0.5,

  /** Hours before start that free cancellation is allowed. Within this → forfeit. */
  FREE_CANCEL_HOURS: 24,

  /** How many days ahead a slot can be booked. */
  MAX_ADVANCE_DAYS: 14,

  /** Minimum notice (hours) before a slot's start that it can be booked. */
  MIN_NOTICE_HOURS: 1,

  /** Admin is identified by this email (set via env; never hardcode secrets). */
  ADMIN_EMAIL: process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? "",
} as const;

/** Promo codes (simulated). code → percentage discount on the TOTAL. */
export const PROMO_CODES: Record<
  string,
  { label: string; percentOff: number }
> = {
  MABAR10: { label: "Mabar group discount", percentOff: 10 },
  COURTS20: { label: "Launch promo", percentOff: 20 },
  PADEL15: { label: "Padel special", percentOff: 15 },
};

/** Compute the deposit (rounded to whole IDR) from a total. */
export function depositOf(total: number): number {
  return Math.round(total * POLICY.DEPOSIT_RATE);
}

/** Compute the balance due at the venue. */
export function balanceOf(total: number): number {
  return total - depositOf(total);
}

/** Is the given email the admin? */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email || !POLICY.ADMIN_EMAIL) return false;
  return email.toLowerCase() === POLICY.ADMIN_EMAIL.toLowerCase();
}

/**
 * Validate whether a slot start time is bookable under the advance/notice rules.
 * Returns an error message string, or null if it's OK to book.
 */
export function validateBookingWindow(
  startTime: Date,
  now = new Date(),
): string | null {
  const diffMs = startTime.getTime() - now.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffDays = diffHours / 24;

  if (diffMs <= 0) {
    return "That time slot is in the past.";
  }
  if (diffHours < POLICY.MIN_NOTICE_HOURS) {
    return `Bookings must be made at least ${POLICY.MIN_NOTICE_HOURS} hour(s) in advance.`;
  }
  if (diffDays > POLICY.MAX_ADVANCE_DAYS) {
    return `You can only book up to ${POLICY.MAX_ADVANCE_DAYS} days ahead.`;
  }
  return null;
}

/** Can this booking still be cancelled for free (outside the cancel window)? */
export function canCancelFree(startTime: Date, now = new Date()): boolean {
  const diffHours = (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);
  return diffHours >= POLICY.FREE_CANCEL_HOURS;
}

/** When must the remaining balance be paid by? (24h before start.) */
export function balanceDeadline(startTime: Date): Date {
  return new Date(startTime.getTime() - POLICY.FREE_CANCEL_HOURS * 3600 * 1000);
}

/** Has the balance-payment deadline passed for a deposit-only booking? */
export function isBalanceOverdue(startTime: Date, now = new Date()): boolean {
  return now.getTime() > balanceDeadline(startTime).getTime();
}

// ─────────────────────────────────────────────────────────────
// Refund engine — the single source of truth for the refund matrix.
//
//   deposit        = 50% of total (always the non-refundable "cost of booking")
//   amountPaid     = deposit (DEPOSIT option) or total (FULL option)
//
// Rules (confirmed):
//   • Deposit only, cancel ≥24h  → refund the deposit.
//   • Deposit only, cancel <24h  → forfeit deposit (refund 0).
//   • Paid in full, cancel (any) → refund everything ABOVE the deposit.
//   • No-show                    → forfeit deposit; refund anything above it.
// ─────────────────────────────────────────────────────────────

export type PaymentType = "DEPOSIT" | "FULL";

export interface RefundResult {
  refund: number; // amount returned to the customer
  forfeited: number; // amount kept by the venue
  reason: string; // human-readable explanation
}

/** Compute the refund for CANCELLING a booking. */
export function computeCancelRefund(params: {
  paymentType: PaymentType;
  amountPaid: number;
  deposit: number;
  startTime: Date;
  now?: Date;
}): RefundResult {
  const { paymentType, amountPaid, deposit, startTime } = params;
  const now = params.now ?? new Date();
  const free = canCancelFree(startTime, now);

  if (paymentType === "FULL") {
    // Deposit is always cut; everything above it is refunded (early or late).
    const refund = Math.max(0, amountPaid - deposit);
    return {
      refund,
      forfeited: amountPaid - refund,
      reason: free
        ? "Paid in full, cancelled 24h+ before — refund everything except the deposit."
        : "Paid in full, cancelled within 24h — deposit forfeited, remaining balance refunded.",
    };
  }

  // DEPOSIT option.
  if (free) {
    return {
      refund: amountPaid, // the deposit comes back
      forfeited: 0,
      reason: "Deposit cancelled 24h+ before — deposit refunded.",
    };
  }
  return {
    refund: 0,
    forfeited: amountPaid,
    reason: "Deposit cancelled within 24h — deposit forfeited.",
  };
}

/** Compute the refund for a NO-SHOW: deposit forfeited, anything above refunded. */
export function computeNoShowRefund(params: {
  amountPaid: number;
  deposit: number;
}): RefundResult {
  const refund = Math.max(0, params.amountPaid - params.deposit);
  return {
    refund,
    forfeited: params.amountPaid - refund,
    reason:
      "No-show — deposit forfeited" +
      (refund > 0 ? ", balance refunded." : "."),
  };
}
