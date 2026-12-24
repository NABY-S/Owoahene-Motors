import { z } from "zod";

export type Field = {
  name: string;
  label: string;
  type?: "number" | "textarea" | "checkbox" | "lookup" | "model" | "select";
  table?: string;
  options?: string[];
  required?: boolean;
  secret?: boolean;
  money?: boolean;
};

export const SECTIONS: { title: string; fields: Field[] }[] = [
  {
    title: "Identification",
    fields: [
      { name: "model_id", label: "Make and model", type: "model", required: true },
      { name: "year", label: "Year", type: "number", required: true },
      { name: "trim", label: "Trim / variant" },
      { name: "generation", label: "Generation" },
      { name: "vin", label: "VIN / chassis (private)", secret: true },
    ],
  },
  {
    title: "Classification",
    fields: [
      { name: "body_type_id", label: "Body type", type: "lookup", table: "vehicle_body_types" },
      { name: "category_id", label: "Category", type: "lookup", table: "vehicle_categories" },
      { name: "condition_id", label: "Condition", type: "lookup", table: "vehicle_conditions" },
      { name: "registration_status", label: "Registration status" },
      { name: "import_origin", label: "Import origin" },
      { name: "customs_status", label: "Customs clearance" },
    ],
  },
  {
    title: "Technical",
    fields: [
      { name: "fuel_type_id", label: "Fuel", type: "lookup", table: "fuel_types" },
      {
        name: "transmission_id",
        label: "Transmission",
        type: "lookup",
        table: "transmission_types",
      },
      { name: "drivetrain_id", label: "Drivetrain", type: "lookup", table: "drivetrain_types" },
      { name: "engine_cc", label: "Engine (cc)", type: "number" },
      { name: "engine_configuration", label: "Engine configuration" },
      { name: "cylinders", label: "Cylinders", type: "number" },
      { name: "horsepower", label: "Horsepower", type: "number" },
      { name: "torque_nm", label: "Torque (Nm)", type: "number" },
      { name: "mileage_km", label: "Mileage (km)", type: "number" },
      { name: "seats", label: "Seats", type: "number" },
      { name: "doors", label: "Doors", type: "number" },
      { name: "steering", label: "Steering", type: "select", options: ["left", "right"] },
    ],
  },
  {
    title: "Appearance and condition",
    fields: [
      { name: "exterior_colour_id", label: "Exterior colour", type: "lookup", table: "colours" },
      { name: "interior_colour_id", label: "Interior colour", type: "lookup", table: "colours" },
      { name: "upholstery", label: "Upholstery" },
      { name: "exterior_condition", label: "Exterior condition" },
      { name: "interior_condition", label: "Interior condition" },
      { name: "mechanical_condition", label: "Mechanical condition" },
    ],
  },
  {
    title: "Price",
    fields: [
      { name: "price", label: "Selling price", type: "number", money: true },
      { name: "previous_price", label: "Previous price", type: "number", money: true },
      {
        name: "currency",
        label: "Currency",
        type: "select",
        options: ["GHS", "USD"],
        required: true,
      },
      { name: "is_negotiable", label: "Negotiable", type: "checkbox" },
      {
        name: "acquisition_cost",
        label: "Cost to you (private)",
        type: "number",
        money: true,
        secret: true,
      },
      { name: "internal_notes", label: "Internal notes (private)", type: "textarea", secret: true },
    ],
  },
  {
    title: "Listing text",
    fields: [
      { name: "headline", label: "Headline" },
      { name: "short_description", label: "Short description", type: "textarea" },
      { name: "description", label: "Full description", type: "textarea" },
      { name: "video_url", label: "Video link (https)" },
      { name: "seo_title", label: "Search engine title" },
      { name: "seo_description", label: "Search engine description", type: "textarea" },
    ],
  },
];

const FIELDS = SECTIONS.flatMap((section) => section.fields);
const uuid = z.uuid();

function parseField(field: Field, raw: string) {
  if (field.type === "checkbox") return raw === "on";
  if (!raw) {
    if (field.required) throw new Error(`${field.label} is required.`);
    return null;
  }
  if (field.type === "lookup" || field.type === "model") {
    if (!uuid.safeParse(raw).success) throw new Error(`${field.label} is not valid.`);
  }
  if (field.type === "number") {
    const value = Number(raw.replace(/,/g, ""));
    const ok = Number.isFinite(value) && value >= 0 && (field.money || Number.isInteger(value));
    if (!ok) throw new Error(`${field.label} must be a positive number.`);
    return value;
  }
  if (field.options && !field.options.includes(raw))
    throw new Error(`${field.label} is not valid.`);
  if (field.name === "video_url" && !/^https:\/\/\S+$/.test(raw)) {
    throw new Error("Video link must start with https://");
  }
  if (raw.length > 5000) throw new Error(`${field.label} is too long.`);
  return raw;
}

/** Splits the form into public vehicle columns and staff-only values. */
export function parseVehicle(values: Record<string, string>) {
  const details: Record<string, unknown> = {};
  const secret: Record<string, unknown> = {};
  for (const field of FIELDS) {
    const value = parseField(field, (values[field.name] ?? "").trim());
    (field.secret ? secret : details)[field.name] = value;
  }
  return { details, secret };
}

export function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Identifies an image by its first bytes rather than trusting the file name or browser. */
export function imageType(bytes: Uint8Array) {
  const starts = (sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);
  if (starts([0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg" };
  if (starts([0x89, 0x50, 0x4e, 0x47])) return { mime: "image/png", ext: "png" };
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export const STATUSES = ["available", "reserved", "pending_sale", "sold", "archived"] as const;
export const PUBLICATION = ["draft", "published", "unpublished"] as const;

export const CATALOGUE = {
  vehicle_brands: "Makes",
  vehicle_models: "Models",
  vehicle_body_types: "Body types",
  vehicle_categories: "Categories",
  fuel_types: "Fuel types",
  transmission_types: "Transmissions",
  drivetrain_types: "Drivetrains",
  colours: "Colours",
  vehicle_conditions: "Conditions",
  feature_categories: "Feature categories",
  vehicle_features: "Features",
} as const;

export type CatalogueTable = keyof typeof CATALOGUE;
export const PARENTS: Partial<Record<CatalogueTable, { table: CatalogueTable; column: string }>> = {
  vehicle_models: { table: "vehicle_brands", column: "brand_id" },
  vehicle_features: { table: "feature_categories", column: "category_id" },
};
