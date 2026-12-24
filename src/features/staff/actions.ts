"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission, requireStaff } from "@/lib/auth/require-staff";
import { ROLES } from "@/lib/auth/roles";
import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const role = z.enum(ROLES);
const id = z.uuid();
const password = z.string().min(12, "Use at least 12 characters.").max(200);
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export type LinkState = { error?: string; link?: string; who?: string };

/** A one-time link the administrator passes on, so no email setup is needed. */
const welcomeLink = (token: string, type: "invite" | "recovery") =>
  `${env.NEXT_PUBLIC_SITE_URL}/admin/welcome?type=${type}&token=${encodeURIComponent(token)}`;

export async function inviteStaff(_previous: LinkState, form: FormData): Promise<LinkState> {
  const actor = await requirePermission("staff.manage");
  const parsed = z
    .object({ email: z.email(), name: z.string().min(2).max(100), role })
    .safeParse({ email: text(form, "email"), name: text(form, "name"), role: text(form, "role") });
  if (!parsed.success) return { error: "Enter a name, a valid email and a role." };
  const service = createServiceClient();
  if (!service) return { error: "The server is missing its service key." };
  const { email, name } = parsed.data;

  const found = await service.from("roles").select("id").eq("code", parsed.data.role).single();
  const created = await service.auth.admin.generateLink({ type: "invite", email });
  if (found.error || created.error) {
    console.error((found.error ?? created.error)!.message);
    return { error: "That account could not be created. The email may already be in use." };
  }
  const userId = created.data.user.id;
  const profile = await service
    .from("profiles")
    .insert({ id: userId, role_id: found.data.id, full_name: name, email });
  if (profile.error) {
    await service.auth.admin.deleteUser(userId);
    return { error: "That account could not be created." };
  }
  await service
    .from("audit_logs")
    .insert({ actor_id: actor.id, action: "INVITE", table_name: "profiles", record_id: userId });
  revalidatePath("/admin/staff");
  return { link: welcomeLink(created.data.properties.hashed_token, "invite"), who: name };
}

export async function resetLink(memberId: string): Promise<LinkState> {
  const actor = await requirePermission("staff.manage");
  const service = createServiceClient();
  if (!service) return { error: "The server is missing its service key." };
  const member = id.parse(memberId);
  const profile = await service
    .from("profiles")
    .select("email, full_name")
    .eq("id", member)
    .single();
  if (!profile.data?.email) return { error: "No email is recorded for this person." };
  const result = await service.auth.admin.generateLink({
    type: "recovery",
    email: profile.data.email,
  });
  if (result.error) return { error: "A link could not be made." };
  await service.from("audit_logs").insert({
    actor_id: actor.id,
    action: "PASSWORD_LINK",
    table_name: "profiles",
    record_id: member,
  });
  return {
    link: welcomeLink(result.data.properties.hashed_token, "recovery"),
    who: profile.data.full_name,
  };
}

export async function updateStaff(memberId: string, form: FormData) {
  await requirePermission("staff.manage");
  const supabase = (await createClient())!;
  const { error } = await supabase.rpc("update_staff", {
    member: id.parse(memberId),
    new_role: role.parse(form.get("role")),
    active: form.get("active") === "true",
  });
  revalidatePath("/admin", "layout");
  const message = error?.code === "P0001" ? error.message : "That could not be saved.";
  redirect(`/admin/staff?${error ? `error=${encodeURIComponent(message)}` : "saved=1"}`);
}

export type PasswordState = { error?: string; saved?: boolean };

/** Uses the one-time link only when the form is submitted, so link previews cannot spend it. */
export async function acceptLink(_previous: PasswordState, form: FormData): Promise<PasswordState> {
  const parsed = password.safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const type = z.enum(["invite", "recovery"]).safeParse(form.get("type"));
  const supabase = await createClient();
  const expired = { error: "This link has expired or was already used. Ask for a new one." };
  if (!supabase || !type.success) return expired;
  const verified = await supabase.auth.verifyOtp({
    type: type.data,
    token_hash: text(form, "token"),
  });
  if (verified.error) return expired;
  const updated = await supabase.auth.updateUser({ password: parsed.data });
  if (updated.error) return { error: "That password was not accepted. Ask for a new link." };
  redirect("/admin");
}

export async function changePassword(
  _previous: PasswordState,
  form: FormData,
): Promise<PasswordState> {
  const staff = await requireStaff();
  const parsed = password.safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const supabase = (await createClient())!;
  const { data } = await supabase.auth.getUser();
  const check = await supabase.auth.signInWithPassword({
    email: data.user?.email ?? "",
    password: String(form.get("current") ?? ""),
  });
  if (check.error || check.data.user?.id !== staff.id)
    return { error: "Your current password is wrong." };
  const updated = await supabase.auth.updateUser({ password: parsed.data });
  return updated.error ? { error: "That password was not accepted." } : { saved: true };
}

export async function setEmailAlerts(form: FormData) {
  await requireStaff();
  await (await createClient())!.rpc("set_email_notifications", {
    wanted: form.get("wanted") === "on",
  });
  revalidatePath("/admin/account");
  redirect("/admin/account?saved=1");
}
