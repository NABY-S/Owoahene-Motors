"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { imageType } from "@/features/inventory/schema";
import { businessSchema } from "@/features/settings/schema";
import { requirePermission } from "@/lib/auth/require-staff";
import { createClient } from "@/lib/supabase/server";

const id = z.uuid();
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function guard() {
  await requirePermission("content.manage");
  return (await createClient())!;
}

function done(error?: string | { message: string } | null): never {
  let note = "saved=1";
  if (error) {
    if (typeof error !== "string") console.error(error.message);
    note = `error=${encodeURIComponent(typeof error === "string" ? error : "That could not be saved.")}`;
  }
  revalidatePath("/", "layout");
  redirect(`/admin/content?${note}`);
}

export async function saveBusiness(form: FormData) {
  const supabase = await guard();
  const values = Object.fromEntries(
    Object.keys(businessSchema.shape).map((key) => [key, text(form, key)]),
  ) as Record<string, unknown>;
  values.phones = text(form, "phones")
    .split(/[,|\n]/)
    .map((p) => p.replace(/\s/g, ""))
    .filter(Boolean);
  const parsed = businessSchema.safeParse(values);
  if (!parsed.success) done(parsed.error.issues[0]!.message);
  const { error } = await supabase
    .from("site_settings")
    .upsert({ key: "business", value: parsed.data, is_public: true }, { onConflict: "key" });
  done(error);
}

export async function saveHomepage(form: FormData) {
  const supabase = await guard();
  const { data } = await supabase
    .from("website_content")
    .select("value")
    .eq("key", "home")
    .maybeSingle();
  const value: Record<string, string> = { ...(data?.value as Record<string, string> | undefined) };
  for (const key of ["heroTitle", "heroText", "about", "banner"])
    value[key] = text(form, key).slice(0, 2000);

  for (const key of ["heroImage", "bannerImage"]) {
    if (form.get(`remove_${key}`) === "on") delete value[key];
    const file = form.get(key);
    if (!(file instanceof File) || file.size === 0) continue;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = imageType(bytes);
    if (!type || file.size > 3.5 * 1024 * 1024)
      done("Photos must be JPEG, PNG or WebP under 3.5 MB.");
    const path = `home/${crypto.randomUUID()}.${type.ext}`;
    const bucket = supabase.storage.from("site-media");
    const upload = await bucket.upload(path, bytes, { contentType: type.mime });
    if (upload.error) done(upload.error);
    value[key] = bucket.getPublicUrl(path).data.publicUrl;
  }
  const { error } = await supabase
    .from("website_content")
    .upsert({ key: "home", value, is_published: true }, { onConflict: "key" });
  done(error);
}

export async function addTestimonial(form: FormData) {
  const supabase = await guard();
  const customer_name = text(form, "customer_name").slice(0, 100);
  const quote = text(form, "quote").slice(0, 600);
  if (!customer_name || !quote) done("Enter the customer's name and words.");
  const { error } = await supabase.from("testimonials").insert({ customer_name, quote });
  done(error);
}

export async function changeTestimonial(testimonialId: string, form: FormData) {
  const supabase = await guard();
  const table = supabase.from("testimonials");
  const target = id.parse(testimonialId);
  const action = z.enum(["show", "hide", "delete"]).parse(form.get("action"));
  const { error } = await (action === "delete"
    ? table.delete().eq("id", target)
    : table.update({ is_published: action === "show" }).eq("id", target));
  done(error);
}

export async function setFeatured(vehicleId: string, featured: boolean) {
  const supabase = await guard();
  const { error } = await supabase.rpc("set_vehicle_featured", {
    vehicle: id.parse(vehicleId),
    featured,
  });
  done(error);
}
