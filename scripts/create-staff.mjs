// Creates a staff account. Run on a trusted computer only: npm run setup:admin
// It asks for the details. They can also be given as: email "Full Name" role (+ STAFF_PASSWORD).
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!url || !key) fail("Fill in the Supabase values in .env.local first.");

let [email, fullName, roleCode] = process.argv.slice(2);
let password = process.env.STAFF_PASSWORD;

if (!email || !fullName || !password) {
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk, encoding);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (question, secret = false) => {
    process.stdout.write(question);
    hidden = secret;
    const { value = "" } = await lines.next();
    hidden = false;
    if (secret) process.stdout.write("\n");
    return value.trim();
  };
  email ||= await ask("Your email address: ");
  fullName ||= await ask("Your full name: ");
  password ||= await ask("Choose a password, 12 characters or more (it stays hidden): ", true);
  rl.close();
}
roleCode ||= "super_admin";

if (!email.includes("@")) fail("That does not look like an email address.");
if (!fullName) fail("A name is required.");
if (password.length < 12) fail("The password must be 12 characters or more.");

const db = createClient(url, key, { auth: { persistSession: false } });
const role = await db.from("roles").select("id").eq("code", roleCode).single();
if (role.error) {
  fail(`Could not read role "${roleCode}". Run: npm run setup:check (${role.error.message})`);
}

const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error) fail(created.error.message);

const profile = await db
  .from("profiles")
  .insert({ id: created.data.user.id, role_id: role.data.id, full_name: fullName, email });
if (profile.error) {
  await db.auth.admin.deleteUser(created.data.user.id);
  fail(profile.error.message);
}
console.log(`Created ${roleCode} account for ${email}`);
