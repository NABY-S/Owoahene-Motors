import { redirect } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { assignees } from "@/features/crm/queries";
import { box, primary } from "@/features/crm/styles";
import { createSale } from "@/features/sales/actions";
import { CurrencySelect, DealFields, Field, PersonSelect } from "@/features/sales/fields";
import {
  RESERVATION,
  db,
  dealChoices,
  expireOverdue,
  requireSales,
  rows,
  type Reservation,
} from "@/features/sales/queries";

export default async function NewSalePage({
  searchParams,
}: {
  searchParams: Promise<{ reservation?: string; error?: string }>;
}) {
  const staff = await requireSales();
  if (!staff.manage) redirect("/admin/sales");
  await expireOverdue();
  const params = await searchParams;
  const wanted = /^[0-9a-f-]{36}$/i.test(params.reservation ?? "") ? params.reservation : undefined;
  const hold = wanted
    ? rows<Reservation | null>(
        await (await db()).from("reservations").select(RESERVATION).eq("id", wanted).maybeSingle(),
      )
    : null;
  const [choices, people] = await Promise.all([
    dealChoices(["available", "reserved", "pending_sale"]),
    assignees(),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="max-w-lg">
      <h1 className="mb-4 text-2xl font-bold">Record a sale</h1>
      <Notice error={params.error} />
      {hold && hold.deposit_status === "received" && (
        <p className="mb-3 text-sm text-muted">
          The deposit already received will be counted as the first payment.
        </p>
      )}
      <form action={createSale} className="space-y-3">
        <input type="hidden" name="reservation_id" value={hold?.id ?? ""} />
        <DealFields {...choices} customer={hold?.customers.id} car={hold?.vehicles.id} />
        <Field label="Selling price">
          <input
            name="selling_price"
            inputMode="decimal"
            required
            defaultValue={hold?.agreed_price ?? ""}
            className={box}
          />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={hold?.currency} />
        </Field>
        <Field label="Date of sale">
          <input
            type="date"
            name="sold_on"
            required
            max={today}
            defaultValue={today}
            className={box}
          />
        </Field>
        <Field label="Salesperson">
          <PersonSelect
            name="salesperson_id"
            people={people}
            value={hold?.assigned_to ?? staff.id}
          />
        </Field>
        <Field label="Notes">
          <textarea name="notes" rows={2} className={box} />
        </Field>
        <p className="text-sm text-muted">Payments are added on the next screen.</p>
        <button className={primary}>Record sale</button>
      </form>
    </div>
  );
}
