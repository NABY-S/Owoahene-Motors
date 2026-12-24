// Says in plain words what is still missing before the site can be tested: npm run setup:check
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
let problems = 0;
const report = (ok, label, fix) => {
  console.log(`${ok ? "OK     " : "PROBLEM"}  ${label}${ok ? "" : ` -> ${fix}`}`);
  if (!ok) problems += 1;
};

report(Number(process.versions.node.split(".")[0]) >= 22, "Node.js version", "install Node 22+");
report(Boolean(url && publishable && secret), "Three Supabase values", "fill in .env.local");

if (url && publishable && secret) {
  const db = createClient(url, secret, { auth: { persistSession: false } });
  const roles = await db.from("roles").select("code");
  report(
    !roles.error && roles.data.length > 0,
    "Database tables",
    `run supabase/setup.sql, and check the URL and secret key (${roles.error?.message ?? "empty"})`,
  );

  const buckets = await db.storage.listBuckets();
  const names = buckets.data?.map((b) => b.id) ?? [];
  report(
    names.includes("vehicle-media") && names.includes("site-media"),
    "Photo storage",
    "run supabase/setup.sql",
  );

  const settings = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: publishable } })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  report(Boolean(settings), "Publishable key accepted", "check the URL and publishable key");
  if (settings) {
    report(
      settings.disable_signup === true,
      "Public sign-up is off",
      "in Supabase, under Authentication, turn off new user sign-ups",
    );
  }

  if (!roles.error) {
    const staff = await db.from("profiles").select("id").limit(1);
    report(Boolean(staff.data?.length), "A staff account", "run: npm run setup:admin");
  }
}

console.log(problems ? `\n${problems} thing(s) to fix.` : "\nAll set. Run: npm run dev");
process.exitCode = problems ? 1 : 0;
