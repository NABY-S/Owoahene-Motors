import "server-only";
import { redirect } from "next/navigation";
import { carName, db, rows, type Customer } from "@/features/crm/queries";
import { requireStaff } from "@/lib/auth/require-staff";

export { carName, db, rows };

/** Managers handle every deal; representatives may look at their own. */
export async function requireSales() {
  const staff = await requireStaff();
  const manage = staff.permissions.includes("sales.manage");
  if (!manage && !staff.permissions.includes("crm.assigned")) redirect("/admin");
  return { ...staff, manage };
}

type Car = {
  id: string;
  reference: string;
  year: number;
  price: number | null;
  currency: string;
  vehicle_models: { name: string; vehicle_brands: { name: string } };
};
export type Reservation = {
  id: string;
  status: string;
  reserved_at: string;
  expires_at: string;
  agreed_price: number;
  currency: string;
  deposit_amount: number;
  deposit_status: string;
  assigned_to: string | null;
  notes: string | null;
  customers: Customer;
  vehicles: Car;
};
export type Sale = {
  id: string;
  selling_price: number;
  currency: string;
  sold_at: string;
  payment_status: string;
  notes: string | null;
  customers: Customer;
  vehicles: Car;
  profiles?: { full_name: string } | null;
  sale_payments: {
    id: string;
    amount: number;
    method: string;
    transaction_reference: string | null;
    paid_at: string;
    voided_at: string | null;
    void_reason: string | null;
  }[];
};

const LINKS = `customers(id, full_name, phone, email),
  vehicles(id, reference, year, price, currency, vehicle_models(name, vehicle_brands(name)))`;
export const RESERVATION = `id, status, reserved_at, expires_at, agreed_price, currency,
  deposit_amount, deposit_status, assigned_to, notes, ${LINKS}`;
export const SALE = `id, selling_price, currency, sold_at, payment_status, notes, ${LINKS},
  sale_payments(id, amount, method, transaction_reference, paid_at, voided_at, void_reason)`;

export async function expireOverdue() {
  const { error } = await (await db()).rpc("expire_reservations");
  if (error) console.error(error.message);
}

/** Choices for a new deal: every customer, and cars that are not sold or archived. */
export async function dealChoices(statuses: string[]) {
  const supabase = await db();
  const [customers, cars] = await Promise.all([
    supabase.from("customers").select("id, full_name, phone, email").order("full_name").limit(1000),
    supabase
      .from("vehicles")
      .select("id, reference, year, price, currency, vehicle_models(name, vehicle_brands(name))")
      .in("status", statuses)
      .order("reference"),
  ]);
  return { customers: rows<Customer[]>(customers), cars: rows<Car[]>(cars) };
}
