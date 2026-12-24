import { z } from "zod";

export const METHODS = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  mobile_money: "Mobile money",
  other: "Other",
} as const;
export const RESERVATION_STATUSES = [
  "pending",
  "active",
  "deposit_received",
  "expired",
  "cancelled",
  "converted",
] as const;
export const OPEN = ["pending", "active", "deposit_received"];
export const DEPOSIT = ["none", "due", "received", "refunded"] as const;

export const amount = z
  .string()
  .transform((v) => v.replace(/,/g, "").trim())
  .pipe(z.string().regex(/^\d{1,11}(\.\d{1,2})?$/, "Enter an amount such as 25000 or 25000.50."))
  .transform(Number);

/** A default reservation end: 17:00 Ghana time, the given number of days ahead. */
export function daysFromNow(days: number) {
  return `${new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)}T17:00`;
}
