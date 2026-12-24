"use server";

import { createPublicClient } from "@/lib/supabase/public";
import { isId } from "./filters";

export async function recordView(id: string) {
  if (isId(id)) await createPublicClient()?.rpc("record_view", { vehicle: id });
}
