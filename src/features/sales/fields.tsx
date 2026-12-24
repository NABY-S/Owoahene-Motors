import { box } from "@/features/crm/styles";
import { carName, type dealChoices } from "./queries";

type Choices = Awaited<ReturnType<typeof dealChoices>>;

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm text-muted">
      {label}
      <span className="mt-1 block [&>*]:w-full [&>*]:text-body">{children}</span>
    </label>
  );
}

export function DealFields({
  customers,
  cars,
  customer,
  car,
}: Choices & { customer?: string; car?: string }) {
  return (
    <>
      <Field label="Customer (add new ones under Customers)">
        <select name="customer_id" required defaultValue={customer ?? ""} className={box}>
          <option value="">Choose…</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name} · {c.phone}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Car">
        <select name="vehicle_id" required defaultValue={car ?? ""} className={box}>
          <option value="">Choose…</option>
          {cars.map((v) => (
            <option key={v.id} value={v.id}>
              {carName(v)}
            </option>
          ))}
        </select>
      </Field>
    </>
  );
}

export function CurrencySelect({ value }: { value?: string }) {
  return (
    <select name="currency" defaultValue={value ?? "GHS"} className={box}>
      <option>GHS</option>
      <option>USD</option>
    </select>
  );
}

export function PersonSelect({
  name,
  people,
  value,
}: {
  name: string;
  people: { id: string; full_name: string }[];
  value?: string | null;
}) {
  return (
    <select name={name} defaultValue={value ?? ""} className={box}>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.full_name}
        </option>
      ))}
    </select>
  );
}
