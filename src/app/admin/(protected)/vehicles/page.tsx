import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { PAGE_SIZE, listVehicles } from "@/features/inventory/queries";
import { PUBLICATION, STATUSES } from "@/features/inventory/schema";
import { requirePermission } from "@/lib/auth/require-staff";
import { money } from "@/lib/format";

const box = "rounded-lg border border-body/15 bg-panel px-3 py-2";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requirePermission("inventory.manage");
  const params = await searchParams;
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const status = STATUSES.find((s) => s === params.status);
  const publication = PUBLICATION.find((s) => s === params.publication);
  const { rows, total } = await listVehicles({ q: params.q, status, publication, page });
  const link = (to: number) =>
    `?${new URLSearchParams({ q: params.q ?? "", status: status ?? "", publication: publication ?? "", page: String(to) })}`;

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Vehicle inventory</h1>
      <form className="mb-4 flex flex-wrap gap-2">
        <input
          name="q"
          defaultValue={params.q}
          placeholder="Make, model or reference"
          className={box}
        />
        <select name="status" defaultValue={status ?? ""} aria-label="Status" className={box}>
          <option value="">All except archived</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
        <select
          name="publication"
          defaultValue={publication ?? ""}
          aria-label="Publication"
          className={box}
        >
          <option value="">Any publication</option>
          {PUBLICATION.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="rounded-lg bg-brand px-4 font-semibold text-page">Filter</button>
      </form>
      {rows.length === 0 ? (
        <p className="text-muted">No vehicles match.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                {["Reference", "Vehicle", "Price", "Status", "Website"].map((h) => (
                  <th key={h} className="p-2 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id} className="border-t border-body/10">
                  <td className="p-2">{v.reference}</td>
                  <td className="p-2">
                    <Link className="text-brand underline" href={`/admin/vehicles/${v.id}`}>
                      {v.year} {v.vehicle_models.vehicle_brands.name} {v.vehicle_models.name}
                    </Link>
                    {v.is_featured && " ★"}
                  </td>
                  <td className="p-2 whitespace-nowrap">{money(v.price, v.currency)}</td>
                  <td className="p-2">
                    <StatusBadge value={v.status} />
                  </td>
                  <td className="p-2">
                    <StatusBadge value={v.publication_status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-4 flex gap-4 text-sm text-muted">
        <span>{total} vehicles</span>
        {page > 1 && <Link href={link(page - 1)}>← Previous</Link>}
        {page * PAGE_SIZE < total && <Link href={link(page + 1)}>Next →</Link>}
      </div>
    </>
  );
}
