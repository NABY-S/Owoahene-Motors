import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Row } from "./reports";

export async function runReport(report: string, from: string, to: string) {
  const { data, error } = await (await createClient())!.rpc("run_report", {
    report,
    date_from: from,
    date_to: to,
  });
  if (error) throw new Error(error.message);
  return data as Row[];
}
