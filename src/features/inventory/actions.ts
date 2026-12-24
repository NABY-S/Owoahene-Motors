"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/require-staff";
import { db } from "./queries";
import {
  CATALOGUE,
  PARENTS,
  STATUSES,
  imageType,
  parseVehicle,
  slugify,
  type CatalogueTable,
} from "./schema";

const id = z.uuid();
const guard = () => requirePermission("inventory.manage");

/** Database messages we wrote ourselves are safe to show; everything else is generic. */
function message(error: { code?: string; message: string }) {
  if (error.code === "P0001") return error.message;
  if (error.code === "23505") return "That value is already in use.";
  console.error(error.message);
  return "Something went wrong. Please try again.";
}

export type VehicleState = {
  error?: string;
  values?: Record<string, string>;
  features?: string[];
  attempt?: number;
};

export async function saveVehicle(
  vehicleId: string | null,
  previous: VehicleState,
  form: FormData,
): Promise<VehicleState> {
  await guard();
  const values: Record<string, string> = {};
  form.forEach((value, key) => {
    if (typeof value === "string") values[key] = value;
  });
  const features = form.getAll("features").map(String);
  const back = { values, features, attempt: (previous.attempt ?? 0) + 1 };

  let parsed;
  try {
    parsed = parseVehicle(values);
    z.array(id).parse(features);
    if (vehicleId) id.parse(vehicleId);
  } catch (error) {
    const text = error instanceof z.ZodError ? "Invalid selection." : (error as Error).message;
    return { ...back, error: text };
  }

  const supabase = await db();
  const { data: model } = await supabase
    .from("vehicle_models")
    .select("name, vehicle_brands(name)")
    .eq("id", parsed.details.model_id as string)
    .single<{ name: string; vehicle_brands: { name: string } }>();
  const slug = slugify(`${parsed.details.year} ${model?.vehicle_brands.name} ${model?.name}`);

  const { data, error } = await supabase.rpc("save_vehicle", {
    vehicle_id: vehicleId,
    details: { ...parsed.details, slug },
    secret: parsed.secret,
    features,
  });
  if (error) return { ...back, error: message(error) };
  revalidatePath("/admin", "layout");
  redirect(`/admin/vehicles/${data}?saved=1`);
}

const change = z.enum(["publish", "unpublish", "feature", "unfeature", "duplicate", ...STATUSES]);

export async function changeVehicle(vehicleId: string, form: FormData) {
  await guard();
  const target = id.parse(vehicleId);
  const action = change.parse(form.get("action"));
  const supabase = await db();
  let next = target;
  let result;
  if (action === "duplicate") {
    result = await supabase.rpc("duplicate_vehicle", { source: target });
    if (result.data) next = result.data as string;
  } else {
    const patch =
      action === "publish"
        ? { publication_status: "published" }
        : action === "unpublish"
          ? { publication_status: "unpublished" }
          : action === "feature" || action === "unfeature"
            ? { is_featured: action === "feature" }
            : { status: action };
    result = await supabase.from("vehicles").update(patch).eq("id", target).select("id").single();
  }
  const query = result.error ? `?error=${encodeURIComponent(message(result.error))}` : "?saved=1";
  revalidatePath("/admin", "layout");
  redirect(`/admin/vehicles/${next}${query}`);
}

export async function uploadPhoto(vehicleId: string, form: FormData) {
  await guard();
  const target = id.parse(vehicleId);
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo." };
  if (file.size > 3.5 * 1024 * 1024) return { error: `${file.name} is too large.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = imageType(bytes);
  if (!type) return { error: `${file.name} is not a JPEG, PNG or WebP photo.` };

  const supabase = await db();
  const path = `${target}/${crypto.randomUUID()}.${type.ext}`;
  const bucket = supabase.storage.from("vehicle-media");
  const upload = await bucket.upload(path, bytes, { contentType: type.mime });
  if (upload.error) return { error: message(upload.error) };
  const { data: last } = await supabase
    .from("vehicle_images")
    .select("position")
    .eq("vehicle_id", target)
    .order("position", { ascending: false })
    .limit(1);
  const { error } = await supabase.from("vehicle_images").insert({
    vehicle_id: target,
    storage_path: path,
    position: (last?.[0]?.position ?? 0) + 1,
    is_primary: !last?.length,
  });
  if (error) {
    await bucket.remove([path]);
    return { error: message(error) };
  }
  revalidatePath(`/admin/vehicles/${target}`);
  return {};
}

export async function changePhoto(vehicleId: string, imageId: string, form: FormData) {
  await guard();
  const image = id.parse(imageId);
  const action = z
    .enum(["primary", "earlier", "later", "remove", "details"])
    .parse(form.get("action"));
  const supabase = await db();
  if (action === "primary") await supabase.rpc("set_primary_image", { image });
  else if (action === "earlier" || action === "later") {
    await supabase.rpc("move_image", { image, step: action === "earlier" ? -1 : 1 });
  } else if (action === "details") {
    await supabase
      .from("vehicle_images")
      .update({
        caption: String(form.get("caption") ?? "").slice(0, 200) || null,
        gallery_category: String(form.get("category") ?? "").slice(0, 50) || null,
      })
      .eq("id", image);
  } else {
    const { data } = await supabase
      .from("vehicle_images")
      .delete()
      .eq("id", image)
      .select("storage_path, is_primary, vehicle_id")
      .single();
    if (data) {
      await supabase.storage.from("vehicle-media").remove([data.storage_path]);
      if (data.is_primary) {
        const { data: first } = await supabase
          .from("vehicle_images")
          .select("id")
          .eq("vehicle_id", data.vehicle_id)
          .order("position")
          .limit(1);
        if (first?.[0]) await supabase.rpc("set_primary_image", { image: first[0].id });
      }
    }
  }
  revalidatePath(`/admin/vehicles/${id.parse(vehicleId)}`);
}

const tables = Object.keys(CATALOGUE) as [CatalogueTable, ...CatalogueTable[]];

export async function saveOption(table: string, form: FormData) {
  await guard();
  const name = z.enum(tables).parse(table);
  const label = String(form.get("name") ?? "")
    .trim()
    .slice(0, 80);
  const existing = String(form.get("id") ?? "");
  const supabase = await db();
  let error = null;
  if (existing) {
    const patch =
      form.get("action") === "toggle"
        ? { is_active: form.get("active") !== "true" }
        : { name: label };
    if ("is_active" in patch || label) {
      ({ error } = await supabase.from(name).update(patch).eq("id", id.parse(existing)));
    }
  } else if (label) {
    const parent = PARENTS[name];
    const row = parent
      ? { name: label, [parent.column]: id.parse(form.get("parent")) }
      : { name: label };
    ({ error } = await supabase.from(name).insert(row));
  }
  revalidatePath("/admin", "layout");
  const extra = error ? `&error=${encodeURIComponent(message(error))}` : "";
  redirect(`/admin/catalogue?list=${name}${extra}`);
}
