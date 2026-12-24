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
  if (!password && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    fail("Enter the password in an interactive terminal, or provide STAFF_PASSWORD securely.");
  }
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
const normalizedEmail = email.trim().toLowerCase();
const emailPattern = normalizedEmail.replace(/[\\%_]/g, "\\$&");
const existingProfile = await db
  .from("profiles")
  .select("id")
  .ilike("email", emailPattern)
  .limit(1);
if (existingProfile.error)
  fail(`Could not check existing profiles: ${existingProfile.error.message}`);
if (existingProfile.data.length)
  fail("A profile with this email already exists. No changes were made.");

const perPage = 100;
for (let page = 1; ; page += 1) {
  const existingUsers = await db.auth.admin.listUsers({ page, perPage });
  if (existingUsers.error)
    fail(`Could not check existing Auth users: ${existingUsers.error.message}`);
  if (existingUsers.data.users.some((user) => user.email?.toLowerCase() === normalizedEmail)) {
    fail("An Auth user with this email already exists. No changes were made.");
  }
  if (existingUsers.data.users.length < perPage) break;
}

const role = await db.from("roles").select("id").eq("code", roleCode).single();
if (role.error) {
  fail(`Could not read role "${roleCode}". Run: npm run setup:check (${role.error.message})`);
}

const created = await db.auth.admin.createUser({
  email: normalizedEmail,
  password,
  email_confirm: true,
});
if (created.error) fail(created.error.message);

const profile = await db.from("profiles").insert({
  id: created.data.user.id,
  role_id: role.data.id,
  full_name: fullName,
  email: normalizedEmail,
  is_active: true,
});
if (profile.error) {
  const cleanup = await db.auth.admin.deleteUser(created.data.user.id);
  if (cleanup.error) {
    fail(
      `Profile creation failed: ${profile.error.message}. Could not remove the newly created Auth user ${created.data.user.id}: ${cleanup.error.message}`,
    );
  }
  fail(profile.error.message);
}
console.log(`Created active ${roleCode} account for ${normalizedEmail}`);
