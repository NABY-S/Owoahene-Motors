// Loads (or removes) the made-up sample vehicles. For a TEST project only.
//   npm run setup:samples    adds them (published only when the site address is this computer)
//   npm run samples:remove   takes them out again
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const remove = process.argv.includes("--remove");
if (!url || !key || (!remove && !process.argv.includes("--yes"))) {
  console.error("Needs Supabase settings, and --yes (add) or --remove. Test projects only.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const check = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};
const bucket = db.storage.from("vehicle-media");
// Invented prices are only ever published on a copy of the site running on your own computer.
const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const publish =
  process.argv.includes("--publish") && ["localhost", "127.0.0.1"].includes(new URL(site).hostname);

if (remove) {
  const rows = check(
    await db
      .from("vehicles")
      .select("id, vehicle_images(storage_path)")
      .like("reference", "SAMPLE-%"),
  );
  for (const row of rows) {
    const paths = row.vehicle_images.map((i) => i.storage_path);
    if (paths.length) check(await bucket.remove(paths));
    check(await db.from("vehicles").delete().eq("id", row.id));
  }
  console.log(`Removed ${rows.length} sample vehicles`);
  process.exit(0);
}

const idOf = async (table, name) =>
  check(await db.from(table).select("id").eq("name", name).single()).id;
const sample = JSON.parse(await readFile("data/sample/vehicles.json", "utf8"));

// Added last to first, so the cars that have photos show as the newest.
for (const v of sample.reverse()) {
  const found = check(await db.from("vehicles").select("id").eq("reference", v.reference));
  if (found.length) continue;
  const row = check(
    await db
      .from("vehicles")
      .insert({
        reference: v.reference,
        slug: v.reference.toLowerCase(),
        model_id: await idOf(
          "vehicle_models",
          v.model === "Land Cruiser Prado" ? "Prado" : v.model,
        ),
        year: v.year,
        body_type_id: await idOf("vehicle_body_types", v.bodyType),
        fuel_type_id: await idOf("fuel_types", v.fuel),
        transmission_id: await idOf("transmission_types", v.transmission),
        drivetrain_id: await idOf("drivetrain_types", v.drivetrain),
        exterior_colour_id: await idOf("colours", v.exteriorColour),
        mileage_km: v.mileageKm,
        price: v.price,
        currency: v.currency,
        status: v.status,
        // Added as a draft first; published below only for local testing.
        publication_status: "draft",
        headline: "SAMPLE - not real stock",
      })
      .select("id")
      .single(),
  );
  for (const [i, image] of v.images.entries()) {
    const path = `${row.id}/${i + 1}.jpg`;
    check(
      await bucket.upload(path, await readFile(`public${image}`), { contentType: "image/jpeg" }),
    );
    check(
      await db
        .from("vehicle_images")
        .insert({ vehicle_id: row.id, storage_path: path, position: i + 1, is_primary: i === 0 }),
    );
  }
  // A car without a photo stays a hidden draft until one is added in the dashboard.
  if (publish && v.images.length) {
    const featured = ["SAMPLE-001", "SAMPLE-002", "SAMPLE-004"].includes(v.reference);
    check(
      await db
        .from("vehicles")
        .update({ publication_status: "published", is_featured: featured })
        .eq("id", row.id),
    );
  }
}
console.log(
  `Sample vehicles are in ${publish ? "(cars with photos published; the rest are drafts)" : "as drafts"}`,
);
