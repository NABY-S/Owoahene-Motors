import Link from "next/link";
import { saveOption } from "@/features/inventory/actions";
import { listOptions } from "@/features/inventory/queries";
import { CATALOGUE, PARENTS, type CatalogueTable } from "@/features/inventory/schema";
import { requirePermission } from "@/lib/auth/require-staff";

const box = "rounded-lg border border-body/15 bg-panel px-3 py-1";
const button = "rounded-full border border-muted/40 px-4 py-1 text-sm";

export default async function CataloguePage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string; error?: string }>;
}) {
  await requirePermission("inventory.manage");
  const { list, error } = await searchParams;
  const tables = Object.keys(CATALOGUE) as CatalogueTable[];
  const table = tables.find((t) => t === list) ?? "vehicle_brands";
  const parent = PARENTS[table];
  const [rows, parents] = await Promise.all([
    listOptions(table, parent?.column),
    parent ? listOptions(parent.table) : [],
  ]);
  const save = saveOption.bind(null, table);

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Makes and lists</h1>
      <nav className="mb-4 flex flex-wrap gap-2">
        {tables.map((t) => (
          <Link
            key={t}
            href={`?list=${t}`}
            className={`${button} ${t === table ? "border-brand text-brand" : ""}`}
          >
            {CATALOGUE[t]}
          </Link>
        ))}
      </nav>
      {error && (
        <p role="alert" className="mb-2 text-red-700">
          {error}
        </p>
      )}
      <form action={save} className="mb-4 flex flex-wrap gap-2">
        {parent && (
          <select name="parent" aria-label="Belongs to" required className={box}>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <input name="name" placeholder="New name" required className={box} />
        <button className="rounded-full bg-brand px-4 font-semibold text-page">Add</button>
      </form>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id}>
            <form action={save} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={row.id} />
              <input type="hidden" name="active" value={String(row.is_active)} />
              <input name="name" defaultValue={row.name} aria-label="Name" className={box} />
              {parent && (
                <span className="text-sm text-muted">
                  {parents.find((p) => p.id === row.parent)?.name}
                </span>
              )}
              <button name="action" value="rename" className={button}>
                Rename
              </button>
              <button name="action" value="toggle" className={button}>
                {row.is_active ? "Hide" : "Show"}
              </button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}
