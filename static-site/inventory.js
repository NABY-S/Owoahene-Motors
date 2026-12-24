const PAGE_SIZE = 12;
const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRIVATE_FIELDS = new Set(["vin", "acquisition_cost", "internal_notes"]);
let activeEditorCleanup = () => {};

const LOOKUP_TABLES = [
  "vehicle_body_types",
  "vehicle_categories",
  "vehicle_conditions",
  "fuel_types",
  "transmission_types",
  "drivetrain_types",
  "colours",
];

const SECTIONS = [
  {
    title: "Identification",
    fields: [
      { name: "model_id", label: "Model", type: "model", required: true },
      { name: "year", label: "Year", type: "number", required: true },
      { name: "trim", label: "Trim / variant" },
      { name: "generation", label: "Generation" },
      { name: "vin", label: "VIN / chassis (private)" },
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
    title: "Technical specifications",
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
      { name: "acquisition_cost", label: "Cost to you (private)", type: "number", money: true },
      { name: "internal_notes", label: "Internal notes (private)", type: "textarea" },
    ],
  },
  {
    title: "Listing text",
    fields: [
      { name: "headline", label: "Headline" },
      { name: "short_description", label: "Short description", type: "textarea" },
      { name: "description", label: "Full description", type: "textarea" },
      { name: "video_url", label: "Video link (HTTPS)" },
      { name: "seo_title", label: "Search engine title" },
      { name: "seo_description", label: "Search engine description", type: "textarea" },
      { name: "extra_specs", label: "Additional specifications (JSON)", type: "textarea" },
    ],
  },
];

const STATUS_OPTIONS = ["available", "reserved", "pending_sale", "sold", "archived"];
const PUBLICATION_OPTIONS = ["draft", "published", "unpublished"];
const SORTS = {
  newest: { column: "created_at", ascending: false },
  price_low: { column: "price", ascending: true },
  price_high: { column: "price", ascending: false },
  year_new: { column: "year", ascending: false },
  year_old: { column: "year", ascending: true },
  mileage_low: { column: "mileage_km", ascending: true },
};

const VEHICLE_COLUMNS = [
  "id",
  "reference",
  "model_id",
  "trim",
  "generation",
  "year",
  "category_id",
  "body_type_id",
  "condition_id",
  "fuel_type_id",
  "transmission_id",
  "drivetrain_id",
  "exterior_colour_id",
  "interior_colour_id",
  "registration_status",
  "import_origin",
  "customs_status",
  "engine_cc",
  "engine_configuration",
  "cylinders",
  "horsepower",
  "torque_nm",
  "mileage_km",
  "seats",
  "doors",
  "steering",
  "upholstery",
  "interior_condition",
  "exterior_condition",
  "mechanical_condition",
  "extra_specs",
  "price",
  "previous_price",
  "currency",
  "is_negotiable",
  "headline",
  "short_description",
  "description",
  "video_url",
  "seo_title",
  "seo_description",
  "is_featured",
  "status",
  "publication_status",
  "published_at",
  "created_at",
].join(",");

function element(tag, text = null, className = "") {
  const item = document.createElement(tag);
  if (text !== null) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function failIfError(result) {
  if (result.error) throw result.error;
  return result.data ?? [];
}

export function sanitizeSearch(value) {
  return String(value ?? "")
    .replace(/[^\p{L}\p{N} -]/gu, "")
    .trim()
    .slice(0, 80);
}

export function validateVehicleDraft(values) {
  const errors = [];
  if (!UUID.test(values.model_id ?? "")) errors.push("Choose a make and model.");
  if (!values.year) {
    errors.push("Year is required.");
  } else if (
    !/^\d+$/.test(values.year) ||
    Number(values.year) < 1950 ||
    Number(values.year) > 2100
  ) {
    errors.push("Year must be between 1950 and 2100.");
  }
  if (values.seats && Number(values.seats) < 1) errors.push("Seats must be greater than zero.");
  if (values.doors && Number(values.doors) < 1) errors.push("Doors must be greater than zero.");
  if (!["GHS", "USD"].includes(values.currency ?? "")) errors.push("Choose GHS or USD.");

  const integers = [
    "engine_cc",
    "cylinders",
    "horsepower",
    "torque_nm",
    "mileage_km",
    "seats",
    "doors",
  ];
  for (const name of integers) {
    const raw = values[name];
    if (raw && (!/^\d+$/.test(raw) || Number(raw) > 2_147_483_647)) {
      errors.push(`${name.replaceAll("_", " ")} must be a non-negative whole number.`);
    }
  }
  for (const name of ["price", "previous_price", "acquisition_cost"]) {
    const raw = values[name];
    if (raw && (!/^\d{1,12}(\.\d{1,2})?$/.test(raw) || Number(raw) > 999_999_999_999.99)) {
      errors.push(
        `${name.replaceAll("_", " ")} must be a non-negative amount with up to two decimals.`,
      );
    }
  }
  for (const field of SECTIONS.flatMap((section) => section.fields)) {
    const value = values[field.name] ?? "";
    if (field.required && !value.trim() && !["model_id", "year", "currency"].includes(field.name)) {
      errors.push(`${field.label} is required.`);
    }
    if (field.type === "lookup" && value && !UUID.test(value)) {
      errors.push(`${field.label} is not valid.`);
    }
    if (value.length > 5000) errors.push(`${field.label} is too long.`);
  }
  if (values.video_url && !/^https:\/\/\S+$/i.test(values.video_url)) {
    errors.push("Video link must start with https://.");
  }
  if (values.extra_specs) {
    try {
      const specs = JSON.parse(values.extra_specs);
      if (!specs || Array.isArray(specs) || typeof specs !== "object") {
        errors.push("Additional specifications must be a JSON object.");
      }
    } catch {
      errors.push("Additional specifications must be valid JSON.");
    }
  }
  return errors;
}

export function validateVehicleSelections(values, featureIds, options, existing = null) {
  const errors = [];
  const brand = options.brands.find((row) => row.id === values.brand_id);
  const existingBrandId = existing?.vehicle_models?.brand_id;
  if (!brand || (!brand.is_active && existingBrandId !== brand.id)) {
    errors.push("Choose an active make.");
  }
  const model = options.models.find((row) => row.id === values.model_id);
  if (!model || (!model.is_active && existing?.model_id !== model.id)) {
    errors.push("Choose an active make and model.");
  }
  if (values.brand_id && model?.brand_id !== values.brand_id) {
    errors.push("Choose a model belonging to the selected make.");
  }
  for (const field of SECTIONS.flatMap((section) => section.fields)) {
    if (field.type !== "lookup" || !values[field.name]) continue;
    const optionRow = options.lookups[field.table].find((row) => row.id === values[field.name]);
    if (!optionRow || (!optionRow.is_active && existing?.[field.name] !== optionRow.id)) {
      errors.push(`Choose an active ${field.label.toLowerCase()}.`);
    }
  }
  const availableFeatures = new Map(options.features.map((feature) => [feature.id, feature]));
  const existingFeatures = new Set(
    existing?.vehicle_feature_assignments?.map((row) => row.feature_id) ?? [],
  );
  if (
    featureIds.some((id) => {
      const feature = availableFeatures.get(id);
      return !feature || (!feature.is_active && !existingFeatures.has(id));
    })
  ) {
    errors.push("Choose only active vehicle features.");
  }
  if (new Set(featureIds).size !== featureIds.length)
    errors.push("A vehicle feature was selected more than once.");
  if (values.steering && !["left", "right"].includes(values.steering)) {
    errors.push("Choose left-hand or right-hand steering.");
  }
  if (values.status && !STATUS_OPTIONS.includes(values.status)) {
    errors.push("Choose a supported stock status.");
  }
  if (values.publication_status && !PUBLICATION_OPTIONS.includes(values.publication_status)) {
    errors.push("Choose a supported publication status.");
  }
  return errors;
}

function slugify(text) {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "vehicle"
  );
}

export function prepareVehiclePayload(values, featureIds, options, existing = null) {
  const errors = [
    ...validateVehicleDraft(values),
    ...validateVehicleSelections(values, featureIds, options, existing),
  ];
  if (errors.length) throw new Error(errors[0]);

  const model = options.models.find((row) => row.id === values.model_id);
  const brand = options.brands.find((row) => row.id === model?.brand_id);
  const details = {};
  const secret = {};

  for (const field of SECTIONS.flatMap((section) => section.fields)) {
    const raw = values[field.name] ?? "";
    let value = raw || null;
    if (field.type === "checkbox") value = raw === "on";
    else if (field.type === "number" && raw) {
      value = field.money ? Number(raw) : Number.parseInt(raw, 10);
    } else if (field.name === "extra_specs" && raw) {
      value = JSON.parse(raw);
    }
    (PRIVATE_FIELDS.has(field.name) ? secret : details)[field.name] = value;
  }

  details.slug = slugify(`${values.year} ${brand?.name ?? ""} ${model?.name ?? ""}`);
  return { details, secret, features: featureIds };
}

export function vehicleValuesFromFormData(data) {
  const values = Object.fromEntries(
    [...data.entries()].filter(
      ([key, value]) => key !== "photos" && key !== "features" && typeof value === "string",
    ),
  );
  if (!values.is_negotiable) values.is_negotiable = "";
  return { values, featureIds: data.getAll("features").map(String) };
}

function imageType(bytes) {
  const starts = (signature, at = 0) =>
    signature.every((byte, index) => bytes[at + index] === byte);
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  return null;
}

export function validateImage(file, bytes) {
  if (!file || file.size <= 0) return "Choose a non-empty image.";
  if (file.size > MAX_IMAGE_BYTES) return "Each image must be 3.5 MB or smaller.";
  if (bytes.byteLength !== file.size) return "The selected image could not be read.";
  const detected = imageType(bytes);
  if (!detected || detected !== file.type) return "Use a valid JPEG, PNG or WebP image.";
  return "";
}

function formatFieldValue(field, value) {
  if (value === null || value === undefined) {
    if (field.name === "currency") return "GHS";
    if (field.name === "extra_specs") return "{}";
    return "";
  }
  if (field.name === "extra_specs" && typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

export function disposeInventory() {
  activeEditorCleanup();
  activeEditorCleanup = () => {};
}

function operationError(error, action) {
  console.error(`Inventory ${action} failed:`, error);
  if (!error?.code && error instanceof Error && error.message.length <= 400) {
    return error.message;
  }
  if (error?.code === "P0001" && String(error.message).includes("price")) {
    return "A selling price is required before publishing.";
  }
  if (error?.code === "23505") return "That value conflicts with an existing record.";
  if (error?.code === "42501" || error?.statusCode === 403) {
    return `Supabase denied ${action}. Confirm your inventory permission and deployed RLS/storage policies.`;
  }
  return `${action} failed. Check your connection and Supabase permissions, then retry.`;
}

async function loadVehicleForEditor(client, id) {
  const result = await client
    .from("vehicles")
    .select(
      `${VEHICLE_COLUMNS},vehicle_models!inner(id,name,brand_id,vehicle_brands!inner(id,name)),vehicle_images(id,storage_path,caption,gallery_category,position,is_primary),vehicle_feature_assignments(feature_id)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) throw new Error("Vehicle not found or not available to this staff account.");

  const [privateResult, imagesResult] = await Promise.all([
    client
      .from("vehicle_private")
      .select("vin,acquisition_cost,internal_notes")
      .eq("vehicle_id", id)
      .maybeSingle(),
    client
      .from("vehicle_images")
      .select("id,storage_path,caption,gallery_category,position,is_primary")
      .eq("vehicle_id", id)
      .order("position")
      .order("created_at"),
  ]);
  if (privateResult.error) throw privateResult.error;
  if (imagesResult.error) throw imagesResult.error;

  const images = imagesResult.data ?? [];
  const photoMap = new Map();
  let photoWarning = "";
  if (images.length) {
    const signed = await client.storage.from("vehicle-media").createSignedUrls(
      images.map((image) => image.storage_path),
      3600,
    );
    if (signed.error) {
      photoWarning = "Image records loaded, but photo access was denied by storage policy.";
      console.error("Could not sign inventory photos:", signed.error);
    } else {
      signed.data?.forEach((photo) => {
        if (photo.error || !photo.signedUrl) {
          photoWarning =
            "Some vehicle photos could not be loaded under the current storage policy.";
        } else {
          photoMap.set(photo.path, photo.signedUrl);
        }
      });
    }
  }
  const vehicle = result.data;
  return {
    ...vehicle,
    vehicle_images: images,
    photoMap,
    photoWarning,
    private_values: privateResult.data ?? {},
  };
}

async function optimizeImage(file, sourceBytes) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([sourceBytes], { type: file.type }), {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The browser could not process this image.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("The browser could not convert this image.");
    if (blob.size > MAX_IMAGE_BYTES) throw new Error("The processed image exceeds 3.5 MB.");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    bitmap?.close();
  }
}

export async function uploadVehicleImage(client, vehicleId, file) {
  const originalBytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateImage(file, originalBytes);
  if (validation) throw new Error(validation);
  const bytes = await optimizeImage(file, originalBytes);
  const existingResult = await client
    .from("vehicle_images")
    .select("position")
    .eq("vehicle_id", vehicleId)
    .order("position", { ascending: false })
    .limit(1);
  if (existingResult.error) throw existingResult.error;

  if (!globalThis.crypto?.randomUUID) {
    throw new Error("Secure random IDs are not available in this browser.");
  }
  const path = `${vehicleId}/${globalThis.crypto.randomUUID()}.jpg`;
  const bucket = client.storage.from("vehicle-media");
  const upload = await bucket.upload(path, bytes, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (upload.error) throw upload.error;

  const images = existingResult.data ?? [];
  const insert = await client.from("vehicle_images").insert({
    vehicle_id: vehicleId,
    storage_path: path,
    position: (images[0]?.position ?? -1) + 1,
    is_primary: images.length === 0,
  });
  if (insert.error) {
    const cleanup = await bucket.remove([path]);
    if (cleanup.error) {
      console.error("Could not clean up an upload without metadata:", cleanup.error);
      throw new Error(
        "Photo metadata could not be saved and the uploaded file could not be cleaned up. Contact an administrator.",
      );
    }
    throw insert.error;
  }
}

async function changeVehicleImage(client, vehicleId, image, action) {
  if (action === "primary") {
    const result = await client.rpc("set_primary_image", { image: image.id });
    if (result.error) throw result.error;
    return;
  }
  if (action === "earlier" || action === "later") {
    const result = await client.rpc("move_image", {
      image: image.id,
      step: action === "earlier" ? -1 : 1,
    });
    if (result.error) throw result.error;
    return;
  }
  const imageResult = await client
    .from("vehicle_images")
    .select("id,vehicle_id,storage_path,is_primary")
    .eq("id", image.id)
    .eq("vehicle_id", vehicleId)
    .single();
  if (imageResult.error) throw imageResult.error;

  const bucket = client.storage.from("vehicle-media");
  const storageResult = await bucket.remove([imageResult.data.storage_path]);
  if (storageResult.error) throw storageResult.error;
  const deleteResult = await client
    .from("vehicle_images")
    .delete()
    .eq("id", image.id)
    .eq("vehicle_id", vehicleId)
    .select("id")
    .maybeSingle();
  if (deleteResult.error) {
    throw new Error(
      "The photo file was removed, but its database record remains. Refresh and retry the removal.",
      { cause: deleteResult.error },
    );
  }
  if (!deleteResult.data) {
    throw new Error("The photo file was removed, but its database record could not be confirmed.");
  }
  if (imageResult.data.is_primary) {
    const next = await client
      .from("vehicle_images")
      .select("id")
      .eq("vehicle_id", vehicleId)
      .order("position")
      .order("created_at")
      .limit(1);
    if (next.error) {
      throw new Error(
        "The photo and its record were removed, but the remaining primary image could not be selected.",
        { cause: next.error },
      );
    }
    if (next.data?.[0]) {
      const primary = await client.rpc("set_primary_image", { image: next.data[0].id });
      if (primary.error) {
        throw new Error(
          "The photo and its record were removed, but the remaining primary image could not be selected.",
          { cause: primary.error },
        );
      }
    }
  }
}

async function loadOptions(client) {
  const [brands, models, groups, features, ...lookupResults] = await Promise.all([
    client.from("vehicle_brands").select("id,name,is_active").order("name"),
    client
      .from("vehicle_models")
      .select("id,name,brand_id,is_active,vehicle_brands(name)")
      .order("name"),
    client.from("feature_categories").select("id,name,is_active").order("name"),
    client.from("vehicle_features").select("id,name,category_id,is_active").order("name"),
    ...LOOKUP_TABLES.map((table) => client.from(table).select("id,name,is_active").order("name")),
  ]);
  return {
    brands: failIfError(brands),
    models: failIfError(models),
    groups: failIfError(groups),
    features: failIfError(features),
    lookups: Object.fromEntries(
      LOOKUP_TABLES.map((table, index) => [table, failIfError(lookupResults[index])]),
    ),
  };
}

function option(select, value, label, selected = false) {
  const entry = element("option", label);
  entry.value = value;
  entry.selected = selected;
  select.append(entry);
}

function activeOptions(select, values, current = "") {
  option(select, "", "Not set", !current);
  values
    .filter((row) => row.is_active || row.id === current)
    .forEach((row) => option(select, row.id, row.name, row.id === current));
}

function readFilterState() {
  const params = new URLSearchParams(location.search);
  const page = Number.parseInt(params.get("page") ?? "1", 10);
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    q: sanitizeSearch(params.get("q")),
    status: STATUS_OPTIONS.includes(params.get("status")) ? params.get("status") : "",
    publication: PUBLICATION_OPTIONS.includes(params.get("publication"))
      ? params.get("publication")
      : "",
    make: UUID.test(params.get("make") ?? "") ? params.get("make") : "",
    model: UUID.test(params.get("model") ?? "") ? params.get("model") : "",
    condition: UUID.test(params.get("condition") ?? "") ? params.get("condition") : "",
    body: UUID.test(params.get("body") ?? "") ? params.get("body") : "",
    fuel: UUID.test(params.get("fuel") ?? "") ? params.get("fuel") : "",
    transmission: UUID.test(params.get("transmission") ?? "") ? params.get("transmission") : "",
    colour: UUID.test(params.get("colour") ?? "") ? params.get("colour") : "",
    sort: Object.hasOwn(SORTS, params.get("sort")) ? params.get("sort") : "newest",
  };
}

function setUrlState(state) {
  const params = new URLSearchParams(location.search);
  for (const key of [
    "q",
    "status",
    "publication",
    "make",
    "model",
    "condition",
    "body",
    "fuel",
    "transmission",
    "colour",
    "sort",
    "page",
  ]) {
    const value = state[key];
    if (!value || (key === "page" && value === 1) || (key === "sort" && value === "newest")) {
      params.delete(key);
    } else {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}`);
}

async function searchVehicles(client, state) {
  const queryText = sanitizeSearch(state.q);
  const modelIds = new Set();
  if (queryText) {
    const modelMatches = failIfError(
      await client.from("vehicle_models").select("id").ilike("name", `%${queryText}%`).limit(1000),
    );
    modelMatches.forEach((row) => modelIds.add(row.id));
    const brandMatches = failIfError(
      await client
        .from("vehicle_models")
        .select("id,vehicle_brands!inner(name)")
        .ilike("vehicle_brands.name", `%${queryText}%`)
        .limit(1000),
    );
    brandMatches.forEach((row) => modelIds.add(row.id));
  }

  let query = client
    .from("vehicles")
    .select(
      `${VEHICLE_COLUMNS},vehicle_models!inner(id,name,brand_id,vehicle_brands!inner(name)),vehicle_images(id,storage_path,caption,gallery_category,position,is_primary),vehicle_feature_assignments(feature_id)`,
      { count: "exact" },
    );
  if (state.status) query = query.eq("status", state.status);
  if (state.publication) query = query.eq("publication_status", state.publication);
  if (state.model) query = query.eq("model_id", state.model);
  if (state.make) query = query.eq("vehicle_models.brand_id", state.make);
  if (state.condition) query = query.eq("condition_id", state.condition);
  if (state.body) query = query.eq("body_type_id", state.body);
  if (state.fuel) query = query.eq("fuel_type_id", state.fuel);
  if (state.transmission) query = query.eq("transmission_id", state.transmission);
  if (state.colour) query = query.eq("exterior_colour_id", state.colour);
  if (queryText) {
    const clauses = [
      `reference.ilike.%${queryText}%`,
      `trim.ilike.%${queryText}%`,
      `headline.ilike.%${queryText}%`,
      `short_description.ilike.%${queryText}%`,
    ];
    if (modelIds.size) clauses.push(`model_id.in.(${[...modelIds].join(",")})`);
    query = query.or(clauses.join(","));
  }
  const sort = SORTS[state.sort];
  const from = (state.page - 1) * PAGE_SIZE;
  const result = await query
    .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
    .order("id", { ascending: true })
    .range(from, from + PAGE_SIZE - 1);
  if (result.error) throw result.error;
  const rows = result.data ?? [];
  const imageSets = rows.map((row) =>
    [...(row.vehicle_images ?? [])].sort(
      (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.position - b.position,
    ),
  );
  const requested = [
    ...new Set(imageSets.flatMap((images) => images.map((image) => image.storage_path))),
  ];
  let photos = new Map();
  let photoWarning = "";
  if (requested.length) {
    try {
      const signed = await client.storage.from("vehicle-media").createSignedUrls(requested, 3600);
      if (signed.error) throw signed.error;
      if (
        !Array.isArray(signed.data) ||
        signed.data.some((image) => image.error || !image.signedUrl)
      ) {
        throw new Error("Vehicle photos could not be read under the current storage policy.");
      }
      photos = new Map(signed.data.map((image) => [image.path, image.signedUrl]));
    } catch (error) {
      console.error("Could not load vehicle photos:", error);
      photoWarning =
        "Vehicle rows loaded, but photo access is unavailable under the current storage policies.";
    }
  }
  return {
    rows: rows.map((row, index) => ({
      ...row,
      photoMap: new Map(
        imageSets[index].map((image) => [image.storage_path, photos.get(image.storage_path) ?? ""]),
      ),
      photoUrl: photos.get(imageSets[index][0]?.storage_path) ?? "",
    })),
    total: result.count ?? 0,
    photoWarning,
  };
}

function lookupName(options, table, id) {
  return options.lookups[table].find((item) => item.id === id)?.name ?? "Not specified";
}

function formatPrice(price, currency) {
  if (price === null || price === undefined) return "Price not listed";
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(price);
}

function renderVehicleCard(row, options, openEditor) {
  const model = row.vehicle_models;
  const brand = model?.vehicle_brands?.name ?? "Unknown make";
  const title = `${row.year} ${brand} ${model?.name ?? "Unknown model"}${row.trim ? ` ${row.trim}` : ""}`;
  const card = element(
    "article",
    null,
    "overflow-hidden rounded-xl border border-body/10 bg-panel",
  );
  if (row.photoUrl) {
    const image = element("img", null, "aspect-[4/3] w-full object-cover");
    image.src = row.photoUrl;
    image.alt = title;
    image.loading = "lazy";
    card.append(image);
  } else {
    card.append(
      element("p", "No vehicle photo", "grid aspect-[4/3] place-items-center text-muted"),
    );
  }
  const details = element("div", null, "space-y-2 p-4");
  details.append(element("p", row.reference, "text-xs font-semibold text-muted"));
  details.append(element("h2", title, "font-semibold"));
  details.append(
    element("p", formatPrice(row.price, row.currency), "text-xl font-bold text-brand"),
  );
  details.append(
    element(
      "p",
      `${row.publication_status.replaceAll("_", " ")} · ${row.status.replaceAll("_", " ")}`,
      "text-xs capitalize text-muted",
    ),
  );
  details.append(
    element(
      "p",
      [
        row.mileage_km === null ? null : `${Number(row.mileage_km).toLocaleString("en-GH")} km`,
        lookupName(options, "vehicle_conditions", row.condition_id),
        lookupName(options, "transmission_types", row.transmission_id),
        lookupName(options, "fuel_types", row.fuel_type_id),
        lookupName(options, "vehicle_body_types", row.body_type_id),
      ]
        .filter((value) => value && value !== "Not specified")
        .join(" · ") || "Specifications not listed",
      "text-sm text-muted",
    ),
  );
  if (row.short_description)
    details.append(element("p", row.short_description, "line-clamp-3 text-sm"));
  const edit = element(
    "button",
    "Edit vehicle",
    "rounded-full border border-muted/40 px-4 py-2 text-sm",
  );
  edit.type = "button";
  edit.addEventListener("click", () => openEditor(row));
  details.append(edit);
  card.append(details);
  return card;
}

function selectField(name, label, rows, current = "", className = "") {
  const wrapper = element("label", label, `text-sm text-muted ${className}`);
  const select = element(
    "select",
    null,
    "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body",
  );
  select.name = name;
  activeOptions(select, rows, current);
  wrapper.append(select);
  return { wrapper, select };
}

function renderEditor(root, client, options, vehicle, back, isCurrent, notice = "") {
  disposeInventory();
  let busy = false;
  const objectUrls = [];
  const cleanup = () => {
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
    objectUrls.length = 0;
  };
  let disabledBeforeBusy = [];
  const setEditorBusy = (next) => {
    if (next) {
      disabledBeforeBusy = [...root.querySelectorAll("button,input,select,textarea")].map(
        (control) => [control, control.disabled],
      );
      disabledBeforeBusy.forEach(([control]) => (control.disabled = true));
      return;
    }
    disabledBeforeBusy.forEach(([control, wasDisabled]) => {
      if (root.contains(control)) control.disabled = wasDisabled;
    });
    disabledBeforeBusy = [];
  };
  activeEditorCleanup = cleanup;
  const isEditorCurrent = () => isCurrent() && activeEditorCleanup === cleanup;
  root.replaceChildren();
  root.append(
    element(
      "h1",
      vehicle ? `Vehicle ${vehicle.reference}` : "New vehicle",
      "mb-4 text-2xl font-bold",
    ),
  );
  root.append(
    element(
      "p",
      "Changes use your signed-in staff session. Supabase grants and RLS remain the authority for every operation.",
      "mb-5 rounded-xl border border-body/10 bg-panel p-4 text-muted",
    ),
  );
  if (notice) root.append(element("p", notice, "mb-4 text-emerald-700"));
  if (vehicle?.photoWarning) {
    root.append(element("p", vehicle.photoWarning, "mb-4 text-amber-900"));
  }

  const form = element("form", null, "space-y-5");
  form.noValidate = true;
  const identity = element("fieldset", null, "rounded-xl border border-body/10 p-4");
  identity.append(element("legend", "Make and model", "px-2 font-semibold text-brand"));
  const brandField = selectField(
    "brand_id",
    "Make",
    options.brands,
    vehicle?.vehicle_models?.brand_id ?? "",
    "mb-3 block",
  );
  const modelField = selectField("model_id", "Model", [], vehicle?.model_id ?? "", "block");
  const fillModels = (brandId, selected = "") => {
    modelField.select.replaceChildren();
    const models = options.models.filter(
      (row) => row.brand_id === brandId && (row.is_active || row.id === selected),
    );
    option(modelField.select, "", "Choose a model", !selected);
    models.forEach((row) => option(modelField.select, row.id, row.name, row.id === selected));
  };
  fillModels(brandField.select.value, vehicle?.model_id ?? "");
  brandField.select.addEventListener("change", () => fillModels(brandField.select.value));
  identity.append(brandField.wrapper, modelField.wrapper);
  form.append(identity);

  for (const section of SECTIONS) {
    const fieldset = element("fieldset", null, "rounded-xl border border-body/10 p-4");
    fieldset.append(element("legend", section.title, "px-2 font-semibold text-brand"));
    const grid = element("div", null, "grid gap-4 sm:grid-cols-2 lg:grid-cols-3");
    for (const field of section.fields) {
      if (field.name === "model_id") continue;
      const current = PRIVATE_FIELDS.has(field.name)
        ? vehicle?.private_values?.[field.name]
        : vehicle?.[field.name];
      const value = formatFieldValue(field, current);
      if (field.type === "checkbox") {
        const label = element("label", null, "flex items-center gap-2 text-sm text-muted");
        const input = element("input");
        input.type = "checkbox";
        input.name = field.name;
        input.checked = current === true;
        label.append(input, document.createTextNode(field.label));
        grid.append(label);
        continue;
      }
      const label = element(
        "label",
        field.label,
        `text-sm text-muted ${field.type === "textarea" ? "sm:col-span-2 lg:col-span-3" : ""}`,
      );
      let input;
      if (field.type === "lookup" || field.type === "select") {
        input = element(
          "select",
          null,
          "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body",
        );
        input.name = field.name;
        option(input, "", field.required ? "Choose…" : "Not set", !value);
        const choices = field.options
          ? field.options.map((name) => ({ id: name, name, is_active: true }))
          : options.lookups[field.table];
        choices
          .filter((row) => row.is_active || row.id === value)
          .forEach((row) => option(input, row.id, row.name, row.id === value));
      } else {
        input = field.type === "textarea" ? element("textarea") : element("input");
        input.name = field.name;
        input.value = value;
        input.className =
          "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body";
        if (field.type === "textarea") input.rows = 3;
        if (field.type === "number") {
          input.type = "number";
          input.min = "0";
          input.step = field.money ? "0.01" : "1";
        } else input.type = "text";
      }
      if (field.required) input.required = true;
      label.append(input);
      grid.append(label);
    }
    fieldset.append(grid);
    form.append(fieldset);
  }

  const features = element("fieldset", null, "rounded-xl border border-body/10 p-4");
  features.append(element("legend", "Features", "px-2 font-semibold text-brand"));
  const featureGrid = element("div", null, "grid gap-4 sm:grid-cols-2 lg:grid-cols-4");
  const currentFeatureIds = new Set(
    vehicle?.vehicle_feature_assignments?.map((row) => row.feature_id) ?? [],
  );
  options.groups.forEach((group) => {
    const groupNode = element("div");
    groupNode.append(element("h3", group.name, "mb-2 font-semibold"));
    options.features
      .filter(
        (feature) =>
          feature.category_id === group.id &&
          (feature.is_active || currentFeatureIds.has(feature.id)),
      )
      .forEach((feature) => {
        const label = element("label", null, "flex items-center gap-2 text-sm text-muted");
        const checkbox = element("input");
        checkbox.type = "checkbox";
        checkbox.name = "features";
        checkbox.value = feature.id;
        checkbox.checked = currentFeatureIds.has(feature.id);
        label.append(checkbox, document.createTextNode(feature.name));
        groupNode.append(label);
      });
    featureGrid.append(groupNode);
  });
  features.append(featureGrid);
  form.append(features);

  const validation = element("p", "", "text-sm");
  validation.setAttribute("role", "status");
  const actions = element("div", null, "flex flex-wrap gap-3");
  const validate = element(
    "button",
    "Validate vehicle",
    "rounded-full border border-muted/40 px-5 py-2",
  );
  validate.type = "button";
  const save = element(
    "button",
    "Save vehicle",
    "rounded-full bg-brand px-6 py-2 font-semibold text-page disabled:opacity-50",
  );
  save.type = "submit";
  const cancel = element(
    "button",
    "Back to inventory",
    "rounded-full border border-muted/40 px-5 py-2",
  );
  cancel.type = "button";
  cancel.addEventListener("click", () => {
    cleanup();
    back();
  });
  actions.append(validate, save, cancel);
  form.append(validation, actions);
  root.append(form);

  const formValues = () => vehicleValuesFromFormData(new FormData(form));
  const validationErrors = () => {
    const { values, featureIds } = formValues();
    return [
      ...validateVehicleDraft(values),
      ...validateVehicleSelections(values, featureIds, options, vehicle),
    ];
  };
  validate.addEventListener("click", () => {
    const errors = validationErrors();
    validation.className = errors.length ? "text-sm text-red-700" : "text-sm text-emerald-700";
    validation.textContent = errors[0] ?? "Vehicle details are valid.";
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isEditorCurrent() || busy) return;
    const { values, featureIds } = formValues();
    let payload;
    try {
      payload = prepareVehiclePayload(values, featureIds, options, vehicle);
    } catch (error) {
      validation.className = "text-sm text-red-700";
      validation.textContent = error.message;
      return;
    }
    busy = true;
    setEditorBusy(true);
    validation.className = "text-sm text-muted";
    validation.textContent = "Saving vehicle...";
    let savedVehicleId = "";
    try {
      const result = await client.rpc("save_vehicle", {
        vehicle_id: vehicle?.id ?? null,
        details: payload.details,
        secret: payload.secret,
        features: payload.features,
      });
      if (result.error) throw result.error;
      if (!UUID.test(result.data ?? "")) throw new Error("Supabase returned no vehicle ID.");
      savedVehicleId = result.data;
      const saved = await loadVehicleForEditor(client, result.data);
      if (!isEditorCurrent()) return;
      cleanup();
      renderEditor(root, client, options, saved, back, isCurrent, "Vehicle saved successfully.");
    } catch (error) {
      if (!isEditorCurrent()) return;
      validation.className = "text-sm text-red-700";
      validation.textContent = savedVehicleId
        ? `Vehicle saved, but its details could not be reloaded. Refresh inventory to continue. ${operationError(error, "reloading the vehicle")}`
        : operationError(error, "saving the vehicle");
    } finally {
      busy = false;
      if (isEditorCurrent()) setEditorBusy(false);
    }
  });

  if (!vehicle) return cleanup;

  const lifecycle = element("fieldset", null, "mt-6 rounded-xl border border-body/10 p-4");
  lifecycle.append(element("legend", "Listing controls", "px-2 font-semibold text-brand"));
  const lifecycleStatus = element(
    "p",
    `Current: ${vehicle.publication_status.replaceAll("_", " ")} · ${vehicle.status.replaceAll("_", " ")}`,
    "mb-3 capitalize text-sm text-muted",
  );
  lifecycle.append(lifecycleStatus);
  const lifecycleActions = element("div", null, "flex flex-wrap items-end gap-3");
  const stockLabel = element("label", "Stock status", "text-sm text-muted");
  const stockSelect = element(
    "select",
    null,
    "mt-1 block rounded-lg border border-body/15 bg-panel px-3 py-2 text-body",
  );
  for (const status of STATUS_OPTIONS.filter((item) => item !== "archived")) {
    option(stockSelect, status, status.replaceAll("_", " "), status === vehicle.status);
  }
  stockLabel.append(stockSelect);
  if (vehicle.status !== "archived") lifecycleActions.append(stockLabel);
  const statusMessage = element("p", "", "text-sm");
  statusMessage.setAttribute("role", "status");
  const updateLifecycle = async (action, patch) => {
    if (!isEditorCurrent() || busy) return;
    busy = true;
    setEditorBusy(true);
    statusMessage.className = "text-sm text-muted";
    statusMessage.textContent = "Saving listing status...";
    let updateApplied = false;
    try {
      const result = await client
        .from("vehicles")
        .update(patch)
        .eq("id", vehicle.id)
        .select("id")
        .single();
      if (result.error) throw result.error;
      updateApplied = true;
      const updated = await loadVehicleForEditor(client, vehicle.id);
      if (!isEditorCurrent()) return;
      cleanup();
      renderEditor(root, client, options, updated, back, isCurrent, action);
    } catch (error) {
      if (!isEditorCurrent()) return;
      statusMessage.className = "text-sm text-red-700";
      statusMessage.textContent = updateApplied
        ? `${action} The listing changed, but refreshed details could not be loaded. ${operationError(error, "reloading vehicle details")}`
        : operationError(error, action.toLowerCase());
    } finally {
      busy = false;
      if (isEditorCurrent()) setEditorBusy(false);
    }
  };
  const stockButton = element(
    "button",
    "Save stock status",
    "rounded-full border border-muted/40 px-4 py-2",
  );
  stockButton.type = "button";
  stockButton.addEventListener("click", () => {
    void updateLifecycle("Stock status updated.", { status: stockSelect.value });
  });
  if (vehicle.status !== "archived") lifecycleActions.append(stockButton);
  if (vehicle.status !== "archived" && vehicle.publication_status === "published") {
    const unpublish = element(
      "button",
      "Unpublish",
      "rounded-full border border-muted/40 px-4 py-2",
    );
    unpublish.type = "button";
    unpublish.addEventListener("click", () => {
      void updateLifecycle("Vehicle unpublished.", { publication_status: "unpublished" });
    });
    lifecycleActions.append(unpublish);
  } else if (vehicle.status !== "archived") {
    const publish = element(
      "button",
      "Publish",
      "rounded-full bg-brand px-4 py-2 font-semibold text-page",
    );
    publish.type = "button";
    publish.addEventListener("click", () => {
      void updateLifecycle("Vehicle published.", { publication_status: "published" });
    });
    lifecycleActions.append(publish);
  }
  if (vehicle.status !== "archived") {
    const archive = element(
      "button",
      "Archive vehicle",
      "rounded-full border border-red-700/40 px-4 py-2 text-red-700",
    );
    archive.type = "button";
    archive.addEventListener("click", () => {
      if (window.confirm("Archive this vehicle? The record and history will be preserved.")) {
        void updateLifecycle("Vehicle archived. Its record was preserved.", { status: "archived" });
      }
    });
    lifecycleActions.append(archive);
  } else {
    const restore = element(
      "button",
      "Restore as unpublished",
      "rounded-full border border-muted/40 px-4 py-2",
    );
    restore.type = "button";
    restore.addEventListener("click", () => {
      if (
        window.confirm(
          "Restore this vehicle as available and unpublished? It will not be public until you publish it.",
        )
      ) {
        void updateLifecycle("Vehicle restored as unpublished.", {
          status: "available",
          publication_status: "unpublished",
        });
      }
    });
    lifecycleActions.append(restore);
  }
  const featuredLabel = element("label", "", "flex items-center gap-2 text-sm text-muted");
  const featured = element("input");
  featured.type = "checkbox";
  featured.checked = vehicle.is_featured === true;
  featured.addEventListener("change", async () => {
    if (!isEditorCurrent() || busy) return;
    busy = true;
    setEditorBusy(true);
    statusMessage.className = "text-sm text-muted";
    statusMessage.textContent = "Saving featured status...";
    try {
      const result = await client.rpc("set_vehicle_featured", {
        vehicle: vehicle.id,
        featured: featured.checked,
      });
      if (result.error) throw result.error;
      vehicle.is_featured = featured.checked;
      statusMessage.className = "text-sm text-emerald-700";
      statusMessage.textContent = "Featured status updated.";
    } catch (error) {
      featured.checked = vehicle.is_featured === true;
      statusMessage.className = "text-sm text-red-700";
      statusMessage.textContent = operationError(error, "updating featured status");
    } finally {
      busy = false;
      if (isEditorCurrent()) setEditorBusy(false);
    }
  });
  featuredLabel.append(featured, document.createTextNode("Featured vehicle"));
  lifecycleActions.append(featuredLabel);
  lifecycle.append(lifecycleActions, statusMessage);
  root.append(lifecycle);

  const imageFieldset = element("fieldset", null, "mt-6 rounded-xl border border-body/10 p-4");
  imageFieldset.append(element("legend", "Vehicle images", "px-2 font-semibold text-brand"));
  imageFieldset.append(
    element(
      "p",
      "JPEG, PNG or WebP, up to 3.5 MB each. Photos are resized and re-encoded as JPEG before upload.",
      "mb-3 text-sm text-muted",
    ),
  );
  const fileLabel = element(
    "label",
    vehicle ? "Add one or more photos" : "Save the vehicle before adding photos",
    "block text-sm text-muted",
  );
  const fileInput = element("input", null, "mt-1 block");
  fileInput.type = "file";
  fileInput.multiple = true;
  fileInput.accept = "image/jpeg,image/png,image/webp";
  fileInput.disabled = !vehicle;
  fileLabel.append(fileInput);
  imageFieldset.append(fileLabel);
  const imageStatus = element("p", "", "mt-2 text-sm");
  imageStatus.setAttribute("role", "status");
  imageFieldset.append(imageStatus);
  const imagePreviews = element("div", null, "mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4");
  imageFieldset.append(imagePreviews);

  const images = [...(vehicle.vehicle_images ?? [])].sort((a, b) => a.position - b.position);
  if (images.length) {
    const gallery = element("div", null, "mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4");
    images.forEach((image, index) => {
      const item = element("figure", null, "rounded-lg border border-body/10 p-2");
      const photo = vehicle.photoMap?.get(image.storage_path);
      if (photo) {
        const img = element("img", null, "aspect-[4/3] w-full rounded object-cover");
        img.src = photo;
        img.alt = image.caption || `${vehicle.reference} vehicle photo`;
        img.loading = "lazy";
        item.append(img);
      } else {
        item.append(
          element("p", "Photo unavailable", "grid aspect-[4/3] place-items-center text-muted"),
        );
      }
      item.append(
        element(
          "figcaption",
          `${image.is_primary ? "Primary · " : ""}${image.caption || image.gallery_category || `Position ${index + 1}`}`,
          "mt-2 text-sm",
        ),
      );
      const controls = element("div", null, "mt-2 flex flex-wrap gap-1");
      const addImageAction = (label, action, disabled = false) => {
        const button = element("button", label, "rounded border border-body/15 px-2 py-1 text-xs");
        button.type = "button";
        button.disabled = disabled;
        button.addEventListener("click", async () => {
          if (!isEditorCurrent() || busy) return;
          if (
            action === "remove" &&
            !window.confirm("Remove this photo from storage and the vehicle record?")
          ) {
            return;
          }
          busy = true;
          setEditorBusy(true);
          imageStatus.className = "mt-2 text-sm text-muted";
          imageStatus.textContent =
            action === "remove" ? "Removing photo..." : "Updating photo order...";
          let actionApplied = false;
          try {
            await changeVehicleImage(client, vehicle.id, image, action);
            actionApplied = true;
            const updated = await loadVehicleForEditor(client, vehicle.id);
            if (!isEditorCurrent()) return;
            cleanup();
            renderEditor(
              root,
              client,
              options,
              updated,
              back,
              isCurrent,
              action === "remove" ? "Photo removed." : "Photo settings updated.",
            );
          } catch (error) {
            if (!isEditorCurrent()) return;
            imageStatus.className = "mt-2 text-sm text-red-700";
            imageStatus.textContent = actionApplied
              ? `Photo operation completed, but the gallery could not be refreshed. ${operationError(error, "reloading vehicle photos")}`
              : operationError(error, "updating vehicle photos");
          } finally {
            busy = false;
            if (isEditorCurrent()) setEditorBusy(false);
          }
        });
        controls.append(button);
      };
      addImageAction("Make primary", "primary", image.is_primary);
      addImageAction("Move earlier", "earlier", index === 0);
      addImageAction("Move later", "later", index === images.length - 1);
      addImageAction("Remove", "remove");
      item.append(controls);
      gallery.append(item);
    });
    imageFieldset.append(gallery);
  } else {
    imageFieldset.append(
      element("p", "No images are recorded for this vehicle.", "mt-3 text-sm text-muted"),
    );
  }

  fileInput.addEventListener("change", async () => {
    const files = Array.from(fileInput.files ?? []);
    imagePreviews.replaceChildren();
    imageStatus.className = "mt-2 text-sm text-muted";
    imageStatus.textContent = "Validating selected images...";
    if (!files.length || !isEditorCurrent() || busy) return;
    const problems = [];
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const error = validateImage(file, bytes);
        if (error) problems.push(`${file.name}: ${error}`);
        else {
          const preview = element("figure", null, "rounded-lg border border-body/10 p-2");
          const image = element("img", null, "aspect-[4/3] w-full rounded object-cover");
          const url = URL.createObjectURL(file);
          objectUrls.push(url);
          image.src = url;
          image.alt = `Preview of ${file.name}`;
          preview.append(
            image,
            element("figcaption", file.name, "mt-2 break-all text-xs text-muted"),
          );
          imagePreviews.append(preview);
        }
      } catch (error) {
        problems.push(`${file.name}: ${error.message || "the image could not be read."}`);
      }
    }
    if (!isEditorCurrent()) return;
    if (problems.length) {
      imageStatus.className = "mt-2 text-sm text-red-700";
      imageStatus.textContent = `${problems.join(" ")} No files were uploaded.`;
      fileInput.value = "";
      return;
    }
    busy = true;
    setEditorBusy(true);
    const failures = [];
    let uploaded = 0;
    for (const file of files) {
      if (!isEditorCurrent()) return;
      imageStatus.textContent = `Uploading ${uploaded + failures.length + 1} of ${files.length}: ${file.name}`;
      try {
        await uploadVehicleImage(client, vehicle.id, file);
        uploaded += 1;
      } catch (error) {
        console.error(`Could not upload vehicle image ${file.name}:`, error);
        failures.push(`${file.name}: ${error.message || "upload failed."}`);
      }
    }
    fileInput.value = "";
    if (!isEditorCurrent()) return;
    if (uploaded) {
      try {
        const updated = await loadVehicleForEditor(client, vehicle.id);
        if (!isEditorCurrent()) return;
        cleanup();
        const outcome =
          failures.length > 0
            ? `${uploaded} photo(s) uploaded; ${failures.length} failed. ${failures.join(" ")}`
            : `${uploaded} photo(s) uploaded successfully.`;
        renderEditor(root, client, options, updated, back, isCurrent, outcome);
      } catch (error) {
        imageStatus.className = "mt-2 text-sm text-red-700";
        imageStatus.textContent = `Upload completed, but the gallery could not be refreshed: ${operationError(error, "loading vehicle photos")}`;
        busy = false;
        setEditorBusy(false);
      }
    } else {
      imageStatus.className = "mt-2 text-sm text-red-700";
      imageStatus.textContent = failures.join(" ") || "No photos were uploaded.";
      busy = false;
      setEditorBusy(false);
    }
  });
  root.append(imageFieldset);
  return cleanup;
}

export async function renderInventory(root, client, staff, isCurrent = () => true) {
  disposeInventory();
  root.replaceChildren();
  if (!staff?.permissions?.includes("inventory.manage")) {
    root.append(element("p", "Your staff account cannot access inventory.", "text-red-700"));
    return;
  }
  const heading = element("h1", "Vehicle inventory", "mb-4 text-2xl font-bold");
  root.append(heading);
  root.append(
    element(
      "p",
      "Inventory records and private details are loaded only for authorized staff. Supabase RLS and grants enforce access for every request.",
      "mb-5 rounded-xl border border-body/10 bg-panel p-4 text-muted",
    ),
  );
  const region = element("section", null);
  root.append(region);
  region.append(element("p", "Loading vehicle inventory...", "text-muted"));

  try {
    const options = await loadOptions(client);
    if (!isCurrent()) return;
    const state = readFilterState();
    const knownIds = (table) => new Set(options.lookups[table].map((row) => row.id));
    if (!knownIds("vehicle_conditions").has(state.condition)) state.condition = "";
    if (!knownIds("vehicle_body_types").has(state.body)) state.body = "";
    if (!knownIds("fuel_types").has(state.fuel)) state.fuel = "";
    if (!knownIds("transmission_types").has(state.transmission)) state.transmission = "";
    if (!knownIds("colours").has(state.colour)) state.colour = "";
    if (!options.brands.some((row) => row.id === state.make)) state.make = "";
    if (!options.models.some((row) => row.id === state.model)) state.model = "";

    const back = () => {
      disposeInventory();
      state.mode = "list";
      void renderList();
    };

    let editorRequest = 0;
    const openEditor = async (selected) => {
      const request = ++editorRequest;
      state.mode = "editor";
      disposeInventory();
      region.replaceChildren(element("p", "Loading vehicle details...", "text-muted"));
      try {
        const detailed = await loadVehicleForEditor(client, selected.id);
        if (!isCurrent() || request !== editorRequest) return;
        renderEditor(region, client, options, detailed, back, isCurrent);
      } catch (error) {
        if (!isCurrent() || request !== editorRequest) return;
        region.replaceChildren(
          element("p", operationError(error, "loading private vehicle details"), "text-red-700"),
        );
        const retry = element(
          "button",
          "Retry",
          "mt-3 rounded-full border border-muted/40 px-4 py-2",
        );
        retry.type = "button";
        retry.addEventListener("click", () => void openEditor(selected));
        const cancel = element(
          "button",
          "Back to inventory",
          "ml-2 mt-3 rounded-full border border-muted/40 px-4 py-2",
        );
        cancel.type = "button";
        cancel.addEventListener("click", back);
        region.append(retry, cancel);
      }
    };

    const renderList = async () => {
      if (!isCurrent()) return;
      state.mode = "list";
      setUrlState(state);
      region.replaceChildren();
      const controls = element("div", null, "mb-5 flex flex-wrap items-end justify-between gap-3");
      const filterForm = element("form", null, "grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-4");
      const searchLabel = element(
        "label",
        "Search reference, make, model, trim or headline",
        "text-sm text-muted",
      );
      const search = element(
        "input",
        null,
        "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body",
      );
      search.type = "search";
      search.name = "q";
      search.maxLength = 80;
      search.value = state.q;
      searchLabel.append(search);
      filterForm.append(searchLabel);
      const statusField = element("label", "Stock status", "text-sm text-muted");
      const statusSelect = element(
        "select",
        null,
        "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body",
      );
      statusSelect.name = "status";
      option(statusSelect, "", "All stock statuses", !state.status);
      STATUS_OPTIONS.forEach((value) =>
        option(statusSelect, value, value.replaceAll("_", " "), value === state.status),
      );
      statusField.append(statusSelect);
      filterForm.append(statusField);
      const publicationField = element("label", "Publication", "text-sm text-muted");
      const publicationSelect = element(
        "select",
        null,
        "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body",
      );
      publicationSelect.name = "publication";
      option(publicationSelect, "", "All publication states", !state.publication);
      PUBLICATION_OPTIONS.forEach((value) =>
        option(publicationSelect, value, value, value === state.publication),
      );
      publicationField.append(publicationSelect);
      filterForm.append(publicationField);
      const makeField = selectField("make", "Make", options.brands, state.make);
      makeField.select.addEventListener("change", () => {
        const selectedMake = makeField.select.value;
        modelField.select.replaceChildren();
        activeOptions(
          modelField.select,
          options.models
            .filter((row) => row.brand_id === selectedMake)
            .map((row) => ({
              ...row,
              name: `${row.vehicle_brands?.name ?? "Unknown make"} ${row.name}`,
            })),
          "",
        );
      });
      filterForm.append(makeField.wrapper);
      const modelField = selectField(
        "model",
        "Model",
        options.models.map((row) => ({
          ...row,
          name: `${row.vehicle_brands?.name ?? "Unknown make"} ${row.name}`,
        })),
        state.model,
      );
      filterForm.append(modelField.wrapper);
      for (const [name, label, table, value] of [
        ["condition", "Condition", "vehicle_conditions", state.condition],
        ["body", "Body type", "vehicle_body_types", state.body],
        ["fuel", "Fuel", "fuel_types", state.fuel],
        ["transmission", "Transmission", "transmission_types", state.transmission],
        ["colour", "Exterior colour", "colours", state.colour],
      ]) {
        filterForm.append(selectField(name, label, options.lookups[table], value).wrapper);
      }
      const sortField = element("label", "Sort", "text-sm text-muted");
      const sortSelect = element(
        "select",
        null,
        "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body",
      );
      sortSelect.name = "sort";
      for (const [value, label] of [
        ["newest", "Newest first"],
        ["price_low", "Price: low to high"],
        ["price_high", "Price: high to low"],
        ["year_new", "Year: newest"],
        ["year_old", "Year: oldest"],
        ["mileage_low", "Mileage: lowest"],
      ])
        option(sortSelect, value, label, value === state.sort);
      sortField.append(sortSelect);
      filterForm.append(sortField);
      const submit = element(
        "button",
        "Apply filters",
        "rounded-full bg-brand px-5 py-2 font-semibold text-page",
      );
      submit.type = "submit";
      filterForm.append(submit);
      const add = element("button", "New vehicle", "rounded-full border border-muted/40 px-5 py-2");
      add.type = "button";
      add.addEventListener("click", () => {
        state.mode = "editor";
        renderEditor(region, client, options, null, back, isCurrent);
      });
      controls.append(filterForm, add);
      const statusLine = element("p", "Loading vehicles...", "mb-3 text-sm text-muted");
      statusLine.setAttribute("role", "status");
      const photoNotice = element("p", "", "mb-3 text-sm text-amber-900");
      const results = element("div", null, "grid gap-5 sm:grid-cols-2 lg:grid-cols-3");
      const pagination = element(
        "div",
        null,
        "mt-5 flex flex-wrap items-center justify-between gap-3",
      );
      region.append(controls, statusLine, photoNotice, results, pagination);
      let listRequest = 0;

      filterForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const values = new FormData(filterForm);
        state.q = sanitizeSearch(values.get("q"));
        state.status = String(values.get("status") ?? "");
        state.publication = String(values.get("publication") ?? "");
        state.make = String(values.get("make") ?? "");
        state.model = String(values.get("model") ?? "");
        state.condition = String(values.get("condition") ?? "");
        state.body = String(values.get("body") ?? "");
        state.fuel = String(values.get("fuel") ?? "");
        state.transmission = String(values.get("transmission") ?? "");
        state.colour = String(values.get("colour") ?? "");
        state.sort = String(values.get("sort") ?? "newest");
        state.page = 1;
        void loadPage();
      });

      const loadPage = async () => {
        const request = ++listRequest;
        submit.disabled = true;
        statusLine.textContent = "Loading vehicles...";
        results.replaceChildren();
        pagination.replaceChildren();
        try {
          const result = await searchVehicles(client, state);
          if (!isCurrent() || state.mode !== "list" || request !== listRequest) return;
          photoNotice.textContent = result.photoWarning;
          const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
          if (state.page > pages) {
            state.page = pages;
            return loadPage();
          }
          statusLine.textContent = result.total
            ? `${result.total.toLocaleString("en-GH")} vehicle(s) · Page ${state.page} of ${pages}`
            : "No vehicles match these filters.";
          if (!result.rows.length) {
            results.append(
              element("p", "No vehicles match the selected search and filters.", "text-muted"),
            );
          } else {
            result.rows.forEach((row) =>
              results.append(
                renderVehicleCard(row, options, (selected) => {
                  void openEditor(selected);
                }),
              ),
            );
          }
          const previous = element(
            "button",
            "Previous",
            "rounded-full border border-muted/40 px-4 py-2",
          );
          previous.type = "button";
          previous.disabled = state.page <= 1;
          previous.addEventListener("click", () => {
            state.page -= 1;
            void loadPage();
          });
          const next = element("button", "Next", "rounded-full border border-muted/40 px-4 py-2");
          next.type = "button";
          next.disabled = state.page >= pages || result.total === 0;
          next.addEventListener("click", () => {
            state.page += 1;
            void loadPage();
          });
          const pageNote = element("span", `Page ${state.page} of ${pages}`, "text-sm text-muted");
          pagination.append(previous, pageNote, next);
          setUrlState(state);
        } catch (error) {
          if (!isCurrent() || request !== listRequest) return;
          console.error("Could not load vehicle inventory:", error);
          statusLine.textContent = "Inventory could not be loaded.";
          const retry = element("button", "Retry", "rounded-full border border-muted/40 px-4 py-2");
          retry.type = "button";
          retry.addEventListener("click", () => void loadPage());
          results.append(
            element(
              "p",
              "Supabase did not return staff inventory or its photos. Check the connection, schema and deployed read policies.",
              "text-red-700",
            ),
            retry,
          );
        } finally {
          if (isCurrent() && request === listRequest) submit.disabled = false;
        }
      };
      await loadPage();
    };

    await renderList();
  } catch (error) {
    if (!isCurrent()) return;
    console.error("Could not load inventory lookups:", error);
    region.replaceChildren(
      element(
        "p",
        "Inventory filters could not be loaded from Supabase. No sample data is shown.",
        "text-red-700",
      ),
    );
    const retry = element("button", "Retry", "mt-3 rounded-full border border-muted/40 px-4 py-2");
    retry.type = "button";
    retry.addEventListener("click", () => void renderInventory(root, client, staff, isCurrent));
    region.append(retry);
  }
}
