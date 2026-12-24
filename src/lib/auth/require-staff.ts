import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isRole, type Role } from "./roles";

export type Staff = { id: string; fullName: string; role: Role; permissions: string[] };

type ProfileRow = {
  full_name: string;
  is_active: boolean;
  roles: { code: string; role_permissions: { permissions: { code: string } }[] } | null;
};

/** Returns the active staff member behind this request, or null. Fails closed. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("full_name, is_active, roles(code, role_permissions(permissions(code)))")
    .eq("id", auth.user.id)
    .maybeSingle<ProfileRow>();
  const role = data?.roles?.code;
  if (!data?.is_active || !isRole(role)) return null;
  const permissions = data.roles?.role_permissions.map((r) => r.permissions.code) ?? [];
  return { id: auth.user.id, fullName: data.full_name, role, permissions };
});

/** Call in every protected page and Server Action. */
export async function requireStaff() {
  return (await getStaff()) ?? redirect("/admin/login");
}

export async function requirePermission(permission: string) {
  const staff = await requireStaff();
  return staff.permissions.includes(permission) ? staff : redirect("/admin");
}
