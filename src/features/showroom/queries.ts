import "server-only";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import { ID_FILTERS, RANGES, type Filters } from "./filters";

export const PAGE_SIZE = 12;

const SELECT = `id, slug, reference, year, trim, price, previous_price, currency, is_negotiable,
  mileage_km, status, engine_cc, horsepower, torque_nm, cylinders, seats, doors, steering,
  engine_configuration, upholstery, registration_status, import_origin, customs_status,
  exterior_condition, interior_condition, mechanical_condition, headline, short_description,
  description, video_url, seo_title, seo_description, body_type_id, model_id,
  vehicle_models!inner(name, brand_id, vehicle_brands(name)),
  vehicle_body_types(name), fuel_types(name), transmission_types(name), drivetrain_types(name),
  vehicle_conditions(name),
  exterior:colours!vehicles_exterior_colour_id_fkey(name),
  interior:colours!vehicles_interior_colour_id_fkey(name),
  vehicle_images(storage_path, caption, is_primary, position),
  vehicle_feature_assignments(vehicle_features(name))`;

type Named = { name: string } | null;
export type Vehicle = {
  id: string;
  slug: string;
  reference: string;
  year: number;
  trim: string | null;
  price: number;
  previous_price: number | null;
  currency: string;
  is_negotiable: boolean;
  mileage_km: number | null;
  status: string;
  engine_cc: number | null;
  horsepower: number | null;
  torque_nm: number | null;
  cylinders: number | null;
  seats: number | null;
  doors: number | null;
  steering: string | null;
  engine_configuration: string | null;
  upholstery: string | null;
  registration_status: string | null;
  import_origin: string | null;
  customs_status: string | null;
  exterior_condition: string | null;
  interior_condition: string | null;
  mechanical_condition: string | null;
  headline: string | null;
  short_description: string | null;
  description: string | null;
  video_url: string | null;
  seo_title: string | null;
  seo_description: string | null;
  body_type_id: string | null;
  model_id: string;
  vehicle_models: { name: string; brand_id: string; vehicle_brands: { name: string } };
  vehicle_body_types: Named;
  fuel_types: Named;
  transmission_types: Named;
  drivetrain_types: Named;
  vehicle_conditions: Named;
  exterior: Named;
  interior: Named;
  vehicle_images: {
    storage_path: string;
    caption: string | null;
    is_primary: boolean;
    position: number;
  }[];
  vehicle_feature_assignments: { vehicle_features: Named }[];
  photos: { url: string; caption: string }[];
};

export const title = (v: Vehicle) =>
  `${v.year} ${v.vehicle_models.vehicle_brands.name} ${v.vehicle_models.name}${v.trim ? ` ${v.trim}` : ""}`;

function base(columns = SELECT, count?: "exact") {
  return createPublicClient()
    ?.from("vehicles")
    .select(columns, { count })
    .eq("publication_status", "published")
    .neq("status", "archived");
}

/** Releases lapsed holds so visitors see correct availability. Does nothing otherwise. */
const expireHolds = cache(async () => {
  await createPublicClient()?.rpc("expire_reservations");
});

/** Signs photo links in one request. Main photo first. */
async function withPhotos(rows: unknown): Promise<Vehicle[]> {
  const vehicles = (rows ?? []) as Vehicle[];
  for (const v of vehicles) {
    v.vehicle_images.sort(
      (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position,
    );
  }
  const paths = vehicles.flatMap((v) => v.vehicle_images.map((i) => i.storage_path));
  const signed = paths.length
    ? (await createPublicClient()!.storage.from("vehicle-media").createSignedUrls(paths, 3600)).data
    : [];
  const urls = new Map(signed?.map((s) => [s.path, s.signedUrl]));
  return vehicles.map((v) => ({
    ...v,
    photos: v.vehicle_images.flatMap((i) => {
      const url = urls.get(i.storage_path);
      return url ? [{ url, caption: i.caption ?? "" }] : [];
    }),
  }));
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function searchVehicles(filters: Filters) {
  await expireHolds();
  let query = base(SELECT, "exact");
  if (!query) return { vehicles: [], total: 0 };
  if (filters.ids.make) query = query.eq("vehicle_models.brand_id", filters.ids.make);
  if (filters.ids.model) query = query.eq("model_id", filters.ids.model);
  for (const [key, column] of Object.entries(ID_FILTERS)) {
    if (filters.ids[key]) query = query.eq(column, filters.ids[key]);
  }
  for (const [key, [column, operator]] of Object.entries(RANGES)) {
    const value = filters.ranges[key];
    if (value !== undefined) query = query[operator](column, value);
  }
  // Price limits are entered in cedis, so dollar listings cannot be compared with them.
  if (filters.ranges.price_min !== undefined || filters.ranges.price_max !== undefined) {
    query = query.eq("currency", "GHS");
  }
  const [column, ascending] = {
    newest: ["published_at", false],
    oldest: ["published_at", true],
    price_low: ["price", true],
    price_high: ["price", false],
    year_new: ["year", false],
    mileage_low: ["mileage_km", true],
  }[filters.sort] as [string, boolean];
  if (column === "price") query = query.order("currency");
  const from = (filters.page - 1) * PAGE_SIZE;
  const { data, count, error } = await query
    .order(column, { ascending, nullsFirst: false })
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  // Asking for a page past the end is not a failure.
  if (error?.code === "PGRST103") return { vehicles: [], total: 0 };
  check(error);
  return { vehicles: await withPhotos(data), total: count ?? 0 };
}

export async function latestVehicles(featuredOnly: boolean, limit = 6) {
  await expireHolds();
  let query = base()?.neq("status", "sold");
  if (!query) return [];
  if (featuredOnly) query = query.eq("is_featured", true);
  const { data, error } = await query.order("published_at", { ascending: false }).limit(limit);
  check(error);
  return withPhotos(data);
}

export const getBySlug = cache(async (slug: string) => {
  await expireHolds();
  const query = base()?.eq("slug", slug);
  if (!query) return null;
  const { data, error } = await query;
  check(error);
  return (await withPhotos(data))[0] ?? null;
});

export async function getByIds(ids: string[]) {
  const query = ids.length ? base()?.in("id", ids) : null;
  if (!query) return [];
  const { data, error } = await query;
  check(error);
  const found = await withPhotos(data);
  return ids.flatMap((id) => found.filter((v) => v.id === id));
}

export async function similarVehicles(vehicle: Vehicle) {
  let query = base()?.neq("id", vehicle.id).neq("status", "sold");
  if (!query) return [];
  query = vehicle.body_type_id
    ? query.eq("body_type_id", vehicle.body_type_id)
    : query.eq("model_id", vehicle.model_id);
  const { data, error } = await query.order("published_at", { ascending: false }).limit(3);
  check(error);
  return withPhotos(data);
}

export type Choice = { id: string; name: string; brand_id?: string };

export const choices = cache(async () => {
  const client = createPublicClient();
  const read = async (table: string, columns = "id, name") => {
    if (!client) return [] as Choice[];
    const { data, error } = await client
      .from(table)
      .select(columns)
      .eq("is_active", true)
      .order("name");
    check(error);
    return data as unknown as Choice[];
  };
  const [make, model, body, fuel, transmission, drivetrain, condition] = await Promise.all([
    read("vehicle_brands"),
    read("vehicle_models", "id, name, brand_id"),
    read("vehicle_body_types"),
    read("fuel_types"),
    read("transmission_types"),
    read("drivetrain_types"),
    read("vehicle_conditions"),
  ]);
  return { make, model, body, fuel, transmission, drivetrain, condition };
});

export async function homeContent() {
  const client = createPublicClient();
  if (!client) return { text: {} as Record<string, string>, testimonials: [] };
  const [content, testimonials, stock] = await Promise.all([
    client.from("website_content").select("value").eq("key", "home").maybeSingle(),
    client.from("testimonials").select("id, customer_name, quote").limit(6),
    base("vehicle_models!inner(brand_id)"),
  ]);
  const stocked = new Set(
    (stock?.data as unknown as { vehicle_models: { brand_id: string } }[] | null)?.map(
      (v) => v.vehicle_models.brand_id,
    ),
  );
  return {
    text: (content.data?.value ?? {}) as Record<string, string>,
    testimonials: testimonials.data ?? [],
    stockedBrands: stocked,
  };
}
