import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { saveCustomer } from "@/features/crm/actions";
import { db, requireCrm, rows, type Customer } from "@/features/crm/queries";
import { box, button, primary } from "@/features/crm/styles";

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; error?: string }>;
}) {
  const staff = await requireCrm();
  const { q: raw, error } = await searchParams;
  const q = String(raw ?? "")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim();
  let query = (await db()).from("customers").select("id, full_name, phone, email");
  if (q) query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%`);
  const customers = rows<Customer[]>(
    await query.order("created_at", { ascending: false }).limit(50),
  );
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Customers</h1>
      <Notice error={error} />
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={raw} placeholder="Name or phone" className={box} />
        <button className={button}>Search</button>
      </form>
      {staff.all && (
        <details className="mb-4">
          <summary className="cursor-pointer text-brand">Add a customer</summary>
          <form action={saveCustomer.bind(null, null)} className="mt-2 flex flex-wrap gap-2">
            <input name="full_name" placeholder="Full name" required className={box} />
            <input name="phone" placeholder="Phone" required className={box} />
            <input name="email" type="email" placeholder="Email (optional)" className={box} />
            <button className={primary}>Add</button>
          </form>
        </details>
      )}
      <ul className="divide-y divide-white/10">
        {customers.map((c) => (
          <li key={c.id} className="flex flex-wrap justify-between gap-2 py-2">
            <Link className="text-brand underline" href={`/admin/customers/${c.id}`}>
              {c.full_name}
            </Link>
            <span className="text-muted">{c.phone}</span>
          </li>
        ))}
      </ul>
      {!customers.length && <p className="text-muted">No customers found.</p>}
    </>
  );
}
