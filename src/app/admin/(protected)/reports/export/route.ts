import { runReport } from "@/features/reports/queries";
import { REPORTS, range, toCsv, type ReportName } from "@/features/reports/reports";
import { requirePermission } from "@/lib/auth/require-staff";
import { createServiceClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const staff = await requirePermission("reports.view");
  const params = new URL(request.url).searchParams;
  const report = (Object.keys(REPORTS) as ReportName[]).find((r) => r === params.get("report"));
  if (!report) return new Response("Unknown report", { status: 400 });
  const { from, to } = range(params.get("from"), params.get("to"));
  const csv = toCsv(await runReport(report, from, to));
  // Exports can contain customer names, so record who took one.
  await createServiceClient()
    ?.from("audit_logs")
    .insert({ actor_id: staff.id, action: "EXPORT", table_name: report });
  return new Response("\uFEFF" + csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${report}-${from}-to-${to}.csv"`,
      "cache-control": "no-store",
    },
  });
}
