import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatAccra } from "@/features/crm/schema";
import { primary } from "@/features/crm/styles";
import { SALE, carName, db, requireSales, rows, type Sale } from "@/features/sales/queries";
import { money } from "@/lib/format";

export default async function SalesPage() {
  const staff = await requireSales();
  const sales = rows<Sale[]>(
    await (await db()).from("sales").select(SALE).order("sold_at", { ascending: false }).limit(200),
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Sales</h1>
        {staff.manage && (
          <Link className={primary} href="/admin/sales/new">
            Record a sale
          </Link>
        )}
      </div>
      {!sales.length && <p className="text-muted">No sales recorded.</p>}
      <ul className="space-y-3">
        {sales.map((s) => (
          <li key={s.id} className="rounded-xl border border-body/10 p-4">
            <p className="flex flex-wrap items-center gap-2">
              <Link className="font-semibold text-brand underline" href={`/admin/sales/${s.id}`}>
                {carName(s.vehicles)}
              </Link>
              <StatusBadge value={s.payment_status} />
            </p>
            <p className="text-sm text-muted">
              {s.customers.full_name} · {money(s.selling_price, s.currency)} ·{" "}
              {formatAccra(s.sold_at).split(",")[0]}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
