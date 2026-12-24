import { redirect } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { assignees } from "@/features/crm/queries";
import { box, primary } from "@/features/crm/styles";
import { createReservation } from "@/features/sales/actions";
import { CurrencySelect, DealFields, Field, PersonSelect } from "@/features/sales/fields";
import { dealChoices, db, expireOverdue, requireSales } from "@/features/sales/queries";
import { daysFromNow } from "@/features/sales/schema";

export default async function NewReservationPage({
  searchParams,
}: {
  searchParams: Promise<{ enquiry?: string; vehicle?: string; customer?: string; error?: string }>;
}) {
  const staff = await requireSales();
  if (!staff.manage) redirect("/admin/reservations");
  await expireOverdue();
  const params = await searchParams;
  let { customer, vehicle } = params;
  const enquiry = /^[0-9a-f-]{36}$/i.test(params.enquiry ?? "") ? params.enquiry : undefined;
  if (enquiry) {
    const { data } = await (
      await db()
    )
      .from("enquiries")
      .select("customer_id, vehicle_id")
      .eq("id", enquiry)
      .maybeSingle();
    customer = data?.customer_id;
    vehicle = data?.vehicle_id;
  }
  const [choices, people] = await Promise.all([dealChoices(["available"]), assignees()]);
  const inAWeek = daysFromNow(7);
  return (
    <div className="max-w-lg">
      <h1 className="mb-4 text-2xl font-bold">New reservation</h1>
      <Notice error={params.error} />
      <form action={createReservation} className="space-y-3">
        <input type="hidden" name="enquiry_id" value={enquiry ?? ""} />
        <DealFields {...choices} customer={customer} car={vehicle} />
        <Field label="Agreed price">
          <input
            name="agreed_price"
            inputMode="decimal"
            required
            defaultValue={choices.cars.find((c) => c.id === vehicle)?.price ?? ""}
            className={box}
          />
        </Field>
        <Field label="Currency">
          <CurrencySelect />
        </Field>
        <Field label="Deposit amount">
          <input name="deposit_amount" inputMode="decimal" defaultValue="0" className={box} />
        </Field>
        <Field label="Deposit">
          <select name="deposit_status" className={box}>
            <option value="none">No deposit</option>
            <option value="due">Expected</option>
            <option value="received">Received</option>
          </select>
        </Field>
        <Field label="Holds until (Ghana time)">
          <input
            type="datetime-local"
            name="expires_at"
            required
            defaultValue={inAWeek}
            className={box}
          />
        </Field>
        <Field label="Handled by">
          <PersonSelect name="assigned_to" people={people} value={staff.id} />
        </Field>
        <Field label="Notes">
          <textarea name="notes" rows={2} className={box} />
        </Field>
        <button className={primary}>Reserve car</button>
      </form>
    </div>
  );
}
