import Link from "next/link";
import { box, button, primary } from "@/features/crm/styles";
import { runReport } from "@/features/reports/queries";
import { REPORTS, range, type ReportName } from "@/features/reports/reports";
import { requirePermission } from "@/lib/auth/require-staff";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ report?: string; from?: string; to?: string }>;
}) {
  await requirePermission("reports.view");
  const params = await searchParams;
  const report = (Object.keys(REPORTS) as ReportName[]).find((r) => r === params.report) ?? "sales";
  const { from, to } = range(params.from, params.to);
  const rows = await runReport(report, from, to);
  const columns = rows[0] ? Object.keys(rows[0]) : [];
  const query = `report=${report}&from=${from}&to=${to}`;
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Reports</h1>
      <form className="mb-4 flex flex-wrap items-end gap-3 text-sm">
        <label>
          Report
          <select name="report" defaultValue={report} key={report} className={`${box} mt-1 block`}>
            {Object.entries(REPORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input type="date" name="from" defaultValue={from} className={`${box} mt-1 block`} />
        </label>
        <label>
          To
          <input type="date" name="to" defaultValue={to} className={`${box} mt-1 block`} />
        </label>
        <button className={primary}>Show</button>
        <Link className={button} href={`/admin/reports/export?${query}`} prefetch={false}>
          Download CSV
        </Link>
      </form>
      {report === "revenue" && (
        <p className="mb-3 max-w-2xl text-sm text-muted">
          <b>Sales value</b> is the price of cars sold. <b>Payments collected</b> is money recorded
          as received in that month. <b>Profit estimate</b> is price minus the cost you entered; it
          ignores other expenses and skips sales with no cost recorded.
        </p>
      )}
      {report === "inventory" && (
        <p className="mb-3 text-sm text-muted">Current stock; dates do not apply.</p>
      )}
      {!rows.length ? (
        <p className="text-muted">No data for these dates.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                {columns.map((c) => (
                  <th key={c} className="p-2 font-normal capitalize">
                    {c.replaceAll("_", " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className="border-t border-body/10">
                  {columns.map((c) => (
                    <td key={c} className="p-2 whitespace-nowrap">
                      {typeof row[c] === "number"
                        ? row[c].toLocaleString("en-GH")
                        : (row[c] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
