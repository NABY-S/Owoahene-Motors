import "server-only";
import { createClient } from "@/lib/supabase/server";
import { SECTIONS, type CatalogueTable } from "./schema";

export async function db() {
  const client = await createClient();
  if (!client) throw new Error("Supabase is not configured");
  return client;
}

function must<T>(result: { data: T | null; error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

export type Option = { id: string; name: string; is_active: boolean; parent?: string };

export async function listOptions(table: CatalogueTable, parentColumn?: string) {
  const supabase = await db();
  const columns = parentColumn
    ? `id, name, is_active, parent:${parentColumn}`
    : "id, name, is_active";
  return must(await supabase.from(table).select(columns).order("name")) as unknown as Option[];
}

/** Choices for every dropdown on the vehicle form, keyed by field name. */
export async function formOptions() {
  const fields = SECTIONS.flatMap((s) => s.fields).filter((f) => f.type === "lookup");
  const [brands, models, featureGroups, features, ...lookups] = await Promise.all([
    listOptions("vehicle_brands"),
    listOptions("vehicle_models", "brand_id"),
    listOptions("feature_categories"),
    listOptions("vehicle_features", "category_id"),
    ...fields.map((f) => listOptions(f.table as CatalogueTable)),
  ]);
  return {
    brands,
    models,
    featureGroups,
    features,
    lookups: Object.fromEntries(fields.map((f, i) => [f.name, lookups[i] ?? []])),
  };
}
export type FormOptions = Awaited<ReturnType<typeof formOptions>>;

export const PAGE_SIZE = 20;

export type VehicleRow = {
  id: string;
  reference: string;
  year: number;
  price: number | null;
  currency: string;
  status: string;
  publication_status: string;
  is_featured: boolean;
  vehicle_models: { name: string; vehicle_brands: { name: string } };
};

const ROW =
  "id, reference, year, price, currency, status, publication_status, is_featured, vehicle_models(name, vehicle_brands(name))";

export async function listVehicles(filter: {
  q?: string;
  status?: string;
  publication?: string;
  page: number;
}) {
  const supabase = await db();
  let query = supabase.from("vehicles").select(ROW, { count: "exact" });
  if (filter.status) query = query.eq("status", filter.status);
  else query = query.neq("status", "archived");
  if (filter.publication) query = query.eq("publication_status", filter.publication);
  if (filter.q) {
    // Keep only characters that cannot change the filter syntax.
    const q = filter.q.replace(/[^\p{L}\p{N} -]/gu, "").trim();
    const models = must(
      await supabase
        .from("vehicle_models")
        .select("id, vehicle_brands!inner(name)")
        .ilike("name", `%${q}%`),
    );
    const byBrand = must(
      await supabase
        .from("vehicle_models")
        .select("id, vehicle_brands!inner(name)")
        .ilike("vehicle_brands.name", `%${q}%`),
    );
    const ids = [...new Set([...models, ...byBrand].map((m) => m.id))];
    const clauses = [`reference.ilike.%${q}%`];
    if (ids.length) clauses.push(`model_id.in.(${ids.join(",")})`);
    query = query.or(clauses.join(","));
  }
  const from = (filter.page - 1) * PAGE_SIZE;
  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  return { rows: data as unknown as VehicleRow[], total: count ?? 0 };
}

export async function overview() {
  const supabase = await db();
  const count = async (column: string, value: string) => {
    const { count: n, error } = await supabase
      .from("vehicles")
      .select("id", { count: "exact", head: true })
      .eq(column, value);
    if (error) throw new Error(error.message);
    return n ?? 0;
  };
  const [available, reserved, pending, sold, drafts] = await Promise.all([
    count("status", "available"),
    count("status", "reserved"),
    count("status", "pending_sale"),
    count("status", "sold"),
    count("publication_status", "draft"),
  ]);
  return [
    ["Available", available],
    ["Reserved", reserved],
    ["Pending sale", pending],
    ["Sold", sold],
    ["Drafts", drafts],
  ] as const;
}

export async function getVehicle(id: string) {
  const supabase = await db();
  const vehicle = must(await supabase.from("vehicles").select("*").eq("id", id).maybeSingle()) as
    | (Record<string, unknown> & {
        id: string;
        reference: string;
        status: string;
        publication_status: string;
        is_featured: boolean;
      })
    | null;
  if (!vehicle) return null;
  const [secret, features, images] = await Promise.all([
    supabase.from("vehicle_private").select("*").eq("vehicle_id", id).maybeSingle(),
    supabase.from("vehicle_feature_assignments").select("feature_id").eq("vehicle_id", id),
    supabase
      .from("vehicle_images")
      .select("id, storage_path, caption, gallery_category, is_primary")
      .eq("vehicle_id", id)
      .order("position")
      .order("created_at"),
  ]);
  const rows = must(images);
  const paths = rows.map((r) => r.storage_path as string);
  const signed = paths.length
    ? must(await supabase.storage.from("vehicle-media").createSignedUrls(paths, 3600))
    : [];
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries({ ...vehicle, ...(must(secret) as object | null) })) {
    values[key] = value === true ? "on" : value === false || value === null ? "" : String(value);
  }
  return {
    vehicle,
    values,
    featureIds: must(features).map((f) => f.feature_id as string),
    images: rows.map((r, i) => ({
      id: r.id as string,
      caption: (r.caption as string | null) ?? "",
      category: (r.gallery_category as string | null) ?? "",
      isPrimary: r.is_primary as boolean,
      url: signed[i]?.signedUrl ?? "",
    })),
  };
}
