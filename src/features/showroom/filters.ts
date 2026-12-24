export const SORTS = {
  newest: "Newest listings",
  oldest: "Oldest listings",
  price_low: "Lowest price",
  price_high: "Highest price",
  year_new: "Newest model year",
  mileage_low: "Lowest mileage",
} as const;
export type Sort = keyof typeof SORTS;

export const ID_FILTERS = {
  body: "body_type_id",
  fuel: "fuel_type_id",
  transmission: "transmission_id",
  drivetrain: "drivetrain_id",
  condition: "condition_id",
} as const;

export const RANGES = {
  year_from: ["year", "gte"],
  year_to: ["year", "lte"],
  price_min: ["price", "gte"],
  price_max: ["price", "lte"],
  mileage_max: ["mileage_km", "lte"],
  engine_min: ["engine_cc", "gte"],
  engine_max: ["engine_cc", "lte"],
} as const;

export type Params = Record<string, string | string[] | undefined>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isId = (value: string) => UUID.test(value);

/** Turns untrusted URL parameters into safe filter values; anything odd is ignored. */
export function parseFilters(params: Params) {
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const ids: Record<string, string> = {};
  for (const key of ["make", "model", ...Object.keys(ID_FILTERS)]) {
    if (isId(one(key))) ids[key] = one(key);
  }
  const ranges: Record<string, number> = {};
  for (const key of Object.keys(RANGES)) {
    const value = Number(one(key).replace(/,/g, ""));
    if (one(key) && Number.isFinite(value) && value >= 0 && value < 1e11) ranges[key] = value;
  }
  const sort: Sort = Object.hasOwn(SORTS, one("sort")) ? (one("sort") as Sort) : "newest";
  const page = Math.min(1000, Math.max(1, Math.floor(Number(one("page"))) || 1));
  return { ids, ranges, sort, page };
}
export type Filters = ReturnType<typeof parseFilters>;

export function toQuery(filters: Filters, page: number) {
  const entries = Object.entries({ ...filters.ids, ...filters.ranges }).map(([k, v]) => [
    k,
    String(v),
  ]);
  return `?${new URLSearchParams([...entries, ["sort", filters.sort], ["page", String(page)]])}`;
}
