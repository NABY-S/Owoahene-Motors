import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import { mergeBusiness } from "./schema";

/** Dealership details as edited in the dashboard. */
export const getBusiness = cache(async () => {
  await connection();
  const result = await createPublicClient()
    ?.from("site_settings")
    .select("value")
    .eq("key", "business")
    .maybeSingle();
  return mergeBusiness(result?.data?.value);
});
