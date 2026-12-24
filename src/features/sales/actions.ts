"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { accraToIso } from "@/features/crm/schema";
import { db, requireSales } from "./queries";
import { DEPOSIT, METHODS, OPEN, amount } from "./schema";

const id = z.uuid();
const currency = z.enum(["GHS", "USD"]);
const method = z.enum(Object.keys(METHODS) as [keyof typeof METHODS]);
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optionalId = (form: FormData, key: string) =>
  text(form, key) ? id.parse(text(form, key)) : null;
type Failure = { code?: string; message: string } | null;

function done(path: string, error?: Failure): never {
  let note = "saved=1";
  if (error) {
    const safe = error.code === "P0001";
    if (!safe) console.error(error.message);
    note = `error=${encodeURIComponent(safe ? error.message : "That could not be saved.")}`;
  }
  revalidatePath("/admin", "layout");
  redirect(`${path}${path.includes("?") ? "&" : "?"}${note}`);
}
const invalid = (path: string, message: string) => done(path, { code: "P0001", message });

async function manager() {
  const staff = await requireSales();
  if (!staff.manage) redirect("/admin");
  return staff;
}

export async function createReservation(form: FormData) {
  const staff = await manager();
  const enquiry = optionalId(form, "enquiry_id");
  const back = `/admin/reservations/new${enquiry ? `?enquiry=${enquiry}` : ""}`;
  const price = amount.safeParse(text(form, "agreed_price"));
  const deposit = amount.safeParse(text(form, "deposit_amount") || "0");
  const expires = accraToIso(text(form, "expires_at"));
  if (!price.success) invalid(back, price.error.issues[0]!.message);
  if (!deposit.success) invalid(back, deposit.error.issues[0]!.message);
  if (!expires) invalid(back, "Choose when the reservation ends.");
  const supabase = await db();
  const { data, error } = await supabase
    .from("reservations")
    .insert({
      customer_id: id.parse(text(form, "customer_id")),
      vehicle_id: id.parse(text(form, "vehicle_id")),
      enquiry_id: enquiry,
      expires_at: expires,
      agreed_price: price.data,
      currency: currency.parse(text(form, "currency")),
      deposit_amount: deposit.data,
      deposit_status: z.enum(DEPOSIT).parse(text(form, "deposit_status")),
      assigned_to: optionalId(form, "assigned_to") ?? staff.id,
      notes: text(form, "notes").slice(0, 2000) || null,
      status: "active",
    })
    .select("id")
    .single();
  done(data ? `/admin/reservations/${data.id}` : back, error);
}

export async function updateReservation(reservationId: string, form: FormData) {
  await manager();
  const target = id.parse(reservationId);
  const back = `/admin/reservations/${target}`;
  const supabase = await db();
  let patch: Record<string, unknown>;
  if (form.get("action") === "cancel") patch = { status: "cancelled" };
  else {
    const price = amount.safeParse(text(form, "agreed_price"));
    const deposit = amount.safeParse(text(form, "deposit_amount") || "0");
    const expires = accraToIso(text(form, "expires_at"));
    if (!price.success) invalid(back, price.error.issues[0]!.message);
    if (!deposit.success) invalid(back, deposit.error.issues[0]!.message);
    if (!expires) invalid(back, "Choose when the reservation ends.");
    const depositStatus = z.enum(DEPOSIT).parse(text(form, "deposit_status"));
    const { data: current } = await supabase
      .from("reservations")
      .select("status")
      .eq("id", target)
      .single();
    patch = {
      agreed_price: price.data,
      deposit_amount: deposit.data,
      deposit_status: depositStatus,
      expires_at: expires,
      assigned_to: optionalId(form, "assigned_to"),
      notes: text(form, "notes").slice(0, 2000) || null,
    };
    // A deposit marked as not received returns the hold to "active".
    if (
      current?.status === "deposit_received" &&
      depositStatus !== "received" &&
      OPEN.includes(current.status)
    ) {
      patch.status = "active";
    }
  }
  const { error } = await supabase
    .from("reservations")
    .update(patch)
    .eq("id", target)
    .select("id")
    .single();
  done(back, error);
}

export async function createSale(form: FormData) {
  await manager();
  const reservation = optionalId(form, "reservation_id");
  const back = `/admin/sales/new${reservation ? `?reservation=${reservation}` : ""}`;
  const price = amount.safeParse(text(form, "selling_price"));
  if (!price.success) invalid(back, price.error.issues[0]!.message);
  const soldOn = text(form, "sold_on");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(soldOn) || soldOn > new Date().toISOString().slice(0, 10)) {
    invalid(back, "Choose a sale date, today or earlier.");
  }
  const supabase = await db();
  const { data, error } = await supabase
    .from("sales")
    .insert({
      customer_id: id.parse(text(form, "customer_id")),
      vehicle_id: id.parse(text(form, "vehicle_id")),
      salesperson_id: id.parse(text(form, "salesperson_id")),
      selling_price: price.data,
      currency: currency.parse(text(form, "currency")),
      sold_at: `${soldOn}T12:00:00Z`,
      notes: text(form, "notes").slice(0, 2000) || null,
    })
    .select("id")
    .single();
  done(data ? `/admin/sales/${data.id}` : back, error);
}

export async function addPayment(saleId: string, form: FormData) {
  await manager();
  const target = id.parse(saleId);
  const back = `/admin/sales/${target}`;
  const paid = amount.safeParse(text(form, "amount"));
  if (!paid.success || paid.data <= 0) invalid(back, "Enter the amount received.");
  const supabase = await db();
  const { error } = await supabase.from("sale_payments").insert({
    sale_id: target,
    amount: paid.data,
    method: method.parse(text(form, "method")),
    transaction_reference: text(form, "reference").slice(0, 100) || null,
  });
  done(back, error);
}

export async function voidPayment(saleId: string, paymentId: string, form: FormData) {
  await manager();
  const back = `/admin/sales/${id.parse(saleId)}`;
  const reason = text(form, "reason").slice(0, 200);
  if (!reason) invalid(back, "Say why the payment is being voided.");
  const supabase = await db();
  const { error } = await supabase
    .from("sale_payments")
    .update({ voided_at: new Date().toISOString(), void_reason: reason })
    .eq("id", id.parse(paymentId))
    .select("id")
    .single();
  done(back, error);
}

export async function refundSale(saleId: string, form: FormData) {
  await manager();
  const sale = id.parse(saleId);
  const back = `/admin/sales/${sale}`;
  const reason = text(form, "reason").slice(0, 500);
  if (!reason || form.get("confirm") !== "on")
    invalid(back, "Give a reason and tick the box to confirm.");
  const { error } = await (await db()).rpc("refund_sale", { sale, reason });
  done(back, error);
}
