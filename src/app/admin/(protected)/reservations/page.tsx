import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { box, primary } from "@/features/crm/styles";
import {
  RESERVATION,
  carName,
  db,
  expireOverdue,
  requireSales,
  rows,
  type Reservation,
} from "@/features/sales/queries";
import { OPEN, RESERVATION_STATUSES } from "@/features/sales/schema";
import { formatAccra } from "@/features/crm/schema";
import { money } from "@/lib/format";

export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const staff = await requireSales();
  await expireOverdue();
  const { status: wanted } = await searchParams;
  const status = RESERVATION_STATUSES.find((s) => s === wanted);
  const query = (await db()).from("reservations").select(RESERVATION);
  const found = rows<Reservation[]>(
    await (status ? query.eq("status", status) : query.in("status", OPEN))
      .order("expires_at")
      .limit(200),
  );
  const now = new Date().toISOString();
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Reservations</h1>
        {staff.manage && (
          <Link className={primary} href="/admin/reservations/new">
            New reservation
          </Link>
        )}
      </div>
      <form className="mb-4 flex gap-2">
        <select name="status" aria-label="Status" defaultValue={status ?? ""} className={box}>
          <option value="">All open</option>
          {RESERVATION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
        <button className={primary}>Filter</button>
      </form>
      {!found.length && <p className="text-muted">No reservations.</p>}
      <ul className="space-y-3">
        {found.map((r) => (
          <li key={r.id} className="rounded-xl border border-body/10 p-4">
            <p className="flex flex-wrap items-center gap-2">
              <Link
                className="font-semibold text-brand underline"
                href={`/admin/reservations/${r.id}`}
              >
                {carName(r.vehicles)}
              </Link>
              <StatusBadge value={r.status} />
              {OPEN.includes(r.status) && r.expires_at < now && (
                <span className="text-sm text-red-700">Overdue</span>
              )}
            </p>
            <p className="text-sm text-muted">
              {r.customers.full_name} · {money(r.agreed_price, r.currency)} · ends{" "}
              {formatAccra(r.expires_at)}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
