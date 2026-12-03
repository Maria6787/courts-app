// Pending drafts + the last receipt, kept in sessionStorage.
// sessionStorage (not localStorage) so a half-finished checkout doesn't linger
// across browser sessions.

import type { BookingDraft, OrderDraft, Receipt } from "./types";

const BOOKING_KEY = "courts_booking_draft";
const ORDER_KEY = "courts_order_draft";
const RECEIPT_KEY = "courts_receipt";

function save<T>(key: string, value: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
function load<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function remove(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

// Booking draft (court reservation → checkout).
export const saveDraft = (d: BookingDraft) => save(BOOKING_KEY, d);
export const loadDraft = () => load<BookingDraft>(BOOKING_KEY);
export const clearDraft = () => remove(BOOKING_KEY);

// Order draft (cart → checkout).
export const saveOrderDraft = (d: OrderDraft) => save(ORDER_KEY, d);
export const loadOrderDraft = () => load<OrderDraft>(ORDER_KEY);
export const clearOrderDraft = () => remove(ORDER_KEY);

// Receipt (checkout → receipt page).
export const saveReceipt = (r: Receipt) => save(RECEIPT_KEY, r);
export const loadReceipt = () => load<Receipt>(RECEIPT_KEY);
export const clearReceipt = () => remove(RECEIPT_KEY);
