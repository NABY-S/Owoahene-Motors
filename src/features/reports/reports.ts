export const REPORTS = {
  inventory: "Inventory",
  sales: "Sales",
  revenue: "Revenue summary",
  enquiries: "Enquiries",
  appointments: "Appointments",
  brands: "Brand performance",
  models: "Model performance",
  salespeople: "Salesperson performance",
  conversion: "Conversion rates",
} as const;
export type ReportName = keyof typeof REPORTS;
export type Row = Record<string, string | number | null>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const valid = (v: unknown): v is string =>
  typeof v === "string" &&
  DATE.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  v >= "2000" &&
  v < "2101";

/** Defaults to the last twelve months. */
export function range(from: unknown, to: unknown, today = new Date()) {
  const end = valid(to) ? to : today.toISOString().slice(0, 10);
  const yearAgo = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1));
  const start = valid(from) ? from : yearAgo.toISOString().slice(0, 10);
  return start <= end ? { from: start, to: end } : { from: end, to: start };
}

/** Quotes every cell, and stops spreadsheet programs treating text as a formula. */
export function toCsv(rows: Row[]) {
  if (!rows.length) return "No data\r\n";
  const columns = Object.keys(rows[0]!);
  const cell = (value: unknown) => {
    let text = value === null || value === undefined ? "" : String(value);
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return [columns, ...rows.map((r) => columns.map((c) => r[c]))]
    .map((line) => line.map(cell).join(","))
    .join("\r\n")
    .concat("\r\n");
}
