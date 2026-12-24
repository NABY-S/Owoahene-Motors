"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, requireCrm } from "./queries";
import { APPOINTMENT_STATUSES, ENQUIRY_STATUSES, accraToIso, person } from "./schema";

const id = z.uuid();
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
type Failure = { code?: string; message: string } | null;

function done(path: string, error?: Failure): never {
  let note = "saved=1";
  if (error) {
    if (error.code !== "P0001") console.error(error.message);
    note = `error=${encodeURIComponent(error.code === "P0001" ? error.message : "That could not be saved.")}`;
  }
  revalidatePath("/admin", "layout");
  redirect(`${path}${path.includes("?") ? "&" : "?"}${note}`);
}

export async function updateEnquiry(enquiryId: string, form: FormData) {
  const staff = await requireCrm();
  const target = id.parse(enquiryId);
  const patch: Record<string, unknown> = {
    status: z.enum(ENQUIRY_STATUSES).parse(form.get("status")),
    follow_up_at: accraToIso(text(form, "follow_up")),
  };
  if (staff.all)
    patch.assigned_to = text(form, "assigned_to") ? id.parse(text(form, "assigned_to")) : null;
  const supabase = await db();
  const { error } = await supabase
    .from("enquiries")
    .update(patch)
    .eq("id", target)
    .select("id")
    .single();
  done(`/admin/enquiries/${target}`, error);
}

export async function addNote(enquiryId: string, form: FormData) {
  const staff = await requireCrm();
  const target = id.parse(enquiryId);
  const note = text(form, "note").slice(0, 2000);
  if (!note) redirect(`/admin/enquiries/${target}`);
  const supabase = await db();
  const { error } = await supabase
    .from("enquiry_activities")
    .insert({ enquiry_id: target, author_id: staff.id, note });
  done(`/admin/enquiries/${target}`, error);
}

export async function saveCustomer(customerId: string | null, form: FormData) {
  const staff = await requireCrm();
  if (!staff.all) redirect("/admin/customers");
  const back = customerId ? `/admin/customers/${id.parse(customerId)}` : "/admin/customers";
  const parsed = person.safeParse({
    full_name: text(form, "full_name"),
    phone: text(form, "phone"),
    email: text(form, "email"),
  });
  if (!parsed.success) done(back, { code: "P0001", message: parsed.error.issues[0]!.message });
  const supabase = await db();
  if (customerId) {
    const { error } = await supabase.from("customers").update(parsed.data).eq("id", customerId);
    done(back, error);
  }
  const { data, error } = await supabase
    .from("customers")
    .insert({ ...parsed.data, created_by: staff.id })
    .select("id")
    .single();
  done(data ? `/admin/customers/${data.id}` : back, error);
}

/** For walk-ins and phone calls. */
export async function addEnquiry(customerId: string, form: FormData) {
  const staff = await requireCrm();
  if (!staff.all) redirect("/admin/customers");
  const customer = id.parse(customerId);
  const supabase = await db();
  const vehicle = text(form, "vehicle");
  const { data, error } = await supabase
    .from("enquiries")
    .insert({
      customer_id: customer,
      vehicle_id: vehicle ? id.parse(vehicle) : null,
      message: text(form, "message").slice(0, 2000),
    })
    .select("id")
    .single();
  done(data ? `/admin/enquiries/${data.id}` : `/admin/customers/${customer}`, error);
}

export async function updateAppointment(appointmentId: string, form: FormData) {
  const staff = await requireCrm();
  const target = id.parse(appointmentId);
  const action = z
    .enum(["assign", "reschedule", ...APPOINTMENT_STATUSES])
    .parse(form.get("action"));
  let patch: Record<string, unknown>;
  if (action === "assign") {
    if (!staff.all) redirect("/admin/appointments");
    const to = text(form, "assigned_to");
    patch = { assigned_to: to ? id.parse(to) : null };
  } else if (action === "reschedule") {
    const starts = accraToIso(text(form, "starts"));
    if (!starts)
      done("/admin/appointments", { code: "P0001", message: "Choose the new date and time." });
    patch = { starts_at: starts, status: "rescheduled" };
  } else patch = { status: action };
  const supabase = await db();
  const { error } = await supabase
    .from("appointments")
    .update(patch)
    .eq("id", target)
    .select("id")
    .single();
  done("/admin/appointments", error);
}
