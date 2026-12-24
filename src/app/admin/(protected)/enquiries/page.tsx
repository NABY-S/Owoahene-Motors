import Link from "next/link";
import { EnquiryTable } from "@/features/crm/enquiry-table";
import { ENQUIRY, db, requireCrm, rows, type Enquiry } from "@/features/crm/queries";
import { ENQUIRY_STATUSES } from "@/features/crm/schema";
import { box, primary } from "@/features/crm/styles";

export default async function EnquiriesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  await requireCrm();
  const params = await searchParams;
  const status = ENQUIRY_STATUSES.find((s) => s === params.status);
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  let query = (await db()).from("enquiries").select(ENQUIRY);
  if (status) query = query.eq("status", status);
  // One extra row tells us whether there is a next page.
  const found = rows<Enquiry[]>(
    await query.order("created_at", { ascending: false }).range((page - 1) * 25, page * 25),
  );
  const link = (to: number) => `?status=${status ?? ""}&page=${to}`;
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Customer enquiries</h1>
      <form className="mb-4 flex gap-2">
        <select name="status" defaultValue={status ?? ""} aria-label="Status" className={box}>
          <option value="">All statuses</option>
          {ENQUIRY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <button className={primary}>Filter</button>
      </form>
      <EnquiryTable enquiries={found.slice(0, 25)} />
      <div className="mt-4 flex gap-4 text-sm text-muted">
        {page > 1 && <Link href={link(page - 1)}>← Previous</Link>}
        {found.length > 25 && <Link href={link(page + 1)}>Next →</Link>}
      </div>
    </>
  );
}
