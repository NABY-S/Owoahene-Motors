"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getStaff } from "@/lib/auth/require-staff";
import { createClient } from "@/lib/supabase/server";

const credentials = z.object({ email: z.email(), password: z.string().min(1).max(200) });

export type LoginState = { error?: string; email?: string };

export async function signIn(_previous: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "");
  const parsed = credentials.safeParse({ email, password: form.get("password") });
  if (!parsed.success) return { error: "Enter your email and password.", email };

  const supabase = await createClient();
  if (!supabase) return { error: "Sign-in is not set up yet.", email };
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  // One message for every failure, so accounts cannot be discovered.
  const failed = { error: "Email or password is incorrect.", email };
  if (error) return failed;
  if (!(await getStaff())) {
    await supabase.auth.signOut();
    return failed;
  }
  redirect("/admin");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase?.auth.signOut();
  redirect("/admin/login");
}
