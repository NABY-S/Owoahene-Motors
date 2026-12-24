import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { assignees } from "@/features/crm/queries";
import { formatAccra } from "@/features/crm/schema";
import { box, button, primary } from "@/features/crm/styles";
import { updateReservation } from "@/features/sales/actions";
import { Field, PersonSelect } from "@/features/sales/fields";
import {
  RESERVATION,
  carName,
  db,
  expireOverdue,
  requireSales,
  rows,
  type Reservation,
} from "@/features/sales/queries";
import { DEPOSIT, OPEN } from "@/features/sales/schema";
import { money } from "@/lib/format";

export default async function ReservationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const staff = await requireSales();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await expireOverdue();
  const r = rows<Reservation | null>(
    await (await db()).from("reservations").select(RESERVATION).eq("id", id).maybeSingle(),
  );
  if (!r) notFound();
  const editable = staff.manage && OPEN.includes(r.status);
  const people = editable ? await assignees() : [];
  return (
    <div className="max-w-lg">
      <h1 className="text-2xl font-bold">{carName(r.vehicles)}</h1>
      <p className="my-2 flex items-center gap-2 text-muted">
        Reserved for {r.customers.full_name} ({r.customers.phone}) <StatusBadge value={r.status} />
      </p>
      <Notice {...await searchParams} />
      {!editable ? (
        <p>
          {money(r.agreed_price, r.currency)} · deposit {money(r.deposit_amount, r.currency)} (
          {r.deposit_status}) · ends {formatAccra(r.expires_at)}
        </p>
      ) : (
        <>
          <Link
            className={`${primary} mb-4 inline-block`}
            href={`/admin/sales/new?reservation=${r.id}`}
          >
            Record the sale
          </Link>
          <form
            key={JSON.stringify(r)}
            action={updateReservation.bind(null, r.id)}
            className="space-y-3"
          >
            <Field label={`Agreed price (${r.currency})`}>
              <input name="agreed_price" required defaultValue={r.agreed_price} className={box} />
            </Field>
            <Field label="Deposit amount">
              <input name="deposit_amount" defaultValue={r.deposit_amount} className={box} />
            </Field>
            <Field label="Deposit">
              <select name="deposit_status" defaultValue={r.deposit_status} className={box}>
                {DEPOSIT.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </Field>
            <Field label="Holds until (Ghana time)">
              <input
                type="datetime-local"
                name="expires_at"
                required
                defaultValue={r.expires_at.slice(0, 16)}
                className={box}
              />
            </Field>
            <Field label="Handled by">
              <PersonSelect name="assigned_to" people={people} value={r.assigned_to} />
            </Field>
            <Field label="Notes">
              <textarea name="notes" rows={2} defaultValue={r.notes ?? ""} className={box} />
            </Field>
            <div className="flex gap-3">
              <button name="action" value="save" className={primary}>
                Save
              </button>
              <button name="action" value="cancel" className={button}>
                Cancel reservation
              </button>
            </div>
          </form>
        </>
      )}
      {r.status === "cancelled" && r.deposit_status === "received" && (
        <p className="mt-3 text-amber-700">
          A deposit was received. Arrange any refund with the customer.
        </p>
      )}
    </div>
  );
}
