import "server-only";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/require-staff";
import { createClient } from "@/lib/supabase/server";

/** CRM pages are for people who handle customers: everyone's, or their assigned ones. */
export async function requireCrm() {
  const staff = await requireStaff();
  const all = staff.permissions.includes("crm.all");
  if (!all && !staff.permissions.includes("crm.assigned")) redirect("/admin");
  return { ...staff, all };
}

export async function db() {
  const client = await createClient();
  if (!client) throw new Error("Supabase is not configured");
  return client;
}

export function rows<T>(result: { data: unknown; error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export type Customer = { id: string; full_name: string; phone: string; email: string | null };
type CarRef = {
  reference: string;
  year: number;
  vehicle_models: { name: string; vehicle_brands: { name: string } };
} | null;
export type Enquiry = {
  id: string;
  enquiry_type: string;
  message: string | null;
  status: string;
  assigned_to: string | null;
  follow_up_at: string | null;
  created_at: string;
  customers: Customer;
  vehicles: CarRef;
};
export type Appointment = {
  id: string;
  kind: string;
  starts_at: string;
  status: string;
  assigned_to: string | null;
  notes: string | null;
  customers: Customer;
  vehicles: CarRef;
};
export type Assignee = { id: string; full_name: string };

export const carName = (v: CarRef) =>
  v
    ? `${v.year} ${v.vehicle_models.vehicle_brands.name} ${v.vehicle_models.name} (${v.reference})`
    : "No particular car";

const CAR = "vehicles(reference, year, vehicle_models(name, vehicle_brands(name)))";
const PEOPLE = "customers(id, full_name, phone, email)";
export const ENQUIRY = `id, enquiry_type, message, status, assigned_to, follow_up_at, created_at, ${PEOPLE}, ${CAR}`;
export const APPOINTMENT = `id, kind, starts_at, status, assigned_to, notes, ${PEOPLE}, ${CAR}`;

export async function assignees() {
  return rows<Assignee[]>(await (await db()).rpc("list_assignees"));
}

export async function crmCounts() {
  const supabase = await db();
  const [fresh, upcoming] = await Promise.all([
    supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "confirmed", "rescheduled"])
      .gte("starts_at", new Date().toISOString()),
  ]);
  return [
    ["New enquiries", fresh.count ?? 0],
    ["Upcoming visits", upcoming.count ?? 0],
  ] as const;
}
