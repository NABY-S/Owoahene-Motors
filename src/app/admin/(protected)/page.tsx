import { crmCounts } from "@/features/crm/queries";
import { box, primary } from "@/features/crm/styles";
import { overview } from "@/features/inventory/queries";
import { BarList, totals } from "@/features/reports/bar-list";
import { runReport } from "@/features/reports/queries";
import { range } from "@/features/reports/reports";
import { requireStaff } from "@/lib/auth/require-staff";
import { money } from "@/lib/format";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const staff = await requireStaff();
  const has = (p: string) => staff.permissions.includes(p);
  const params = await searchParams;
  const { from, to } = range(params.from, params.to);
  const cards: (readonly [string, string | number])[] = [
    ...(has("inventory.manage") ? await overview() : []),
    ...(staff.permissions.some((p) => p.startsWith("crm.")) ? await crmCounts() : []),
  ];
  const data = has("reports.view")
    ? await Promise.all(
        [
          "revenue",
          "enquiries",
          "inventory",
          "stock_brands",
          "stock_categories",
          "most_viewed",
          "most_enquired",
        ].map((name) => runReport(name, from, to)),
      )
    : null;
  const [
    revenue = [],
    enquiries = [],
    inventory = [],
    brands = [],
    categories = [],
    viewed = [],
    asked = [],
  ] = data ?? [];

  if (data) {
    cards.unshift(["Total vehicles", inventory.reduce((n, r) => n + Number(r.vehicles), 0)]);
    cards.push(["Enquiries in period", enquiries.reduce((n, r) => n + Number(r.enquiries), 0)]);
    for (const currency of ["GHS", "USD"]) {
      const value = revenue
        .filter((r) => r.currency === currency)
        .reduce((n, r) => n + Number(r.sales_value), 0);
      if (value || currency === "GHS")
        cards.push([`Sales value in period (${currency})`, money(value, currency)]);
    }
  }
  const named = (rows: typeof viewed, value: string) =>
    rows.map((r) => ({ label: `${r.vehicle} (${r.reference})`, value: Number(r[value]) }));
  const counted = (rows: typeof brands) =>
    rows.map((r) => ({ label: String(r.name), value: Number(r.vehicles) }));
  const currencies = [...new Set(revenue.map((r) => String(r.currency)))];

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Welcome, {staff.fullName}</h1>
      {data && (
        <form className="mb-4 flex flex-wrap items-end gap-3 text-sm">
          <label>
            From
            <input type="date" name="from" defaultValue={from} className={`${box} mt-1 block`} />
          </label>
          <label>
            To
            <input type="date" name="to" defaultValue={to} className={`${box} mt-1 block`} />
          </label>
          <button className={primary}>Apply dates</button>
        </form>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-body/10 bg-panel p-4">
            <p className="text-sm text-muted">{label}</p>
            <p className="text-2xl font-bold break-words text-brand">{value}</p>
          </div>
        ))}
      </div>
      {data && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {(currencies.length ? currencies : ["GHS"]).map((currency) => (
            <BarList
              key={currency}
              title={`Monthly sales (${currency})`}
              items={totals(
                revenue.filter((r) => r.currency === currency),
                "month",
                "sales_value",
              )}
              format={(n) => money(n, currency)}
            />
          ))}
          <BarList title="Enquiries by month" items={totals(enquiries, "month", "enquiries")} />
          <BarList title="Inventory by status" items={totals(inventory, "status", "vehicles")} />
          <BarList title="Stock by make" items={counted(brands)} />
          <BarList title="Stock by category" items={counted(categories)} />
          <BarList title="Most viewed cars" items={named(viewed, "views")} />
          <BarList title="Most enquired-about cars" items={named(asked, "enquiries")} />
        </div>
      )}
    </>
  );
}
