import { notFound } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { addEnquiry, saveCustomer } from "@/features/crm/actions";
import { EnquiryTable } from "@/features/crm/enquiry-table";
import {
  APPOINTMENT,
  ENQUIRY,
  carName,
  db,
  requireCrm,
  rows,
  type Appointment,
  type Customer,
  type Enquiry,
} from "@/features/crm/queries";
import { formatAccra } from "@/features/crm/schema";
import { box, primary } from "@/features/crm/styles";

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const staff = await requireCrm();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await db();
  const customer = rows<Customer | null>(
    await supabase
      .from("customers")
      .select("id, full_name, phone, email")
      .eq("id", id)
      .maybeSingle(),
  );
  if (!customer) notFound();
  const [enquiries, visits, cars] = await Promise.all([
    supabase
      .from("enquiries")
      .select(ENQUIRY)
      .eq("customer_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("appointments")
      .select(APPOINTMENT)
      .eq("customer_id", id)
      .order("starts_at", { ascending: false }),
    supabase
      .from("vehicles")
      .select("id, reference, year, vehicle_models(name, vehicle_brands(name))")
      .in("status", ["available", "reserved"])
      .order("reference"),
  ]);
  return (
    <div className="max-w-4xl">
      <h1 className="mb-3 text-2xl font-bold">{customer.full_name}</h1>
      <Notice {...await searchParams} />
      {staff.all ? (
        <form action={saveCustomer.bind(null, customer.id)} className="mb-6 flex flex-wrap gap-2">
          <input
            name="full_name"
            aria-label="Full name"
            defaultValue={customer.full_name}
            required
            className={box}
          />
          <input
            name="phone"
            aria-label="Phone"
            defaultValue={customer.phone}
            required
            className={box}
          />
          <input
            name="email"
            aria-label="Email"
            type="email"
            defaultValue={customer.email ?? ""}
            className={box}
          />
          <button className={primary}>Save</button>
        </form>
      ) : (
        <p className="mb-6 text-muted">
          {customer.phone} {customer.email}
        </p>
      )}
      <h2 className="mb-2 font-semibold text-brand">Enquiries</h2>
      <EnquiryTable enquiries={rows<Enquiry[]>(enquiries)} />
      {staff.all && (
        <details className="my-3">
          <summary className="cursor-pointer text-brand">Record a call or walk-in</summary>
          <form action={addEnquiry.bind(null, customer.id)} className="mt-2 flex flex-wrap gap-2">
            <select name="vehicle" aria-label="Car" className={box}>
              <option value="">No particular car</option>
              {rows<(Enquiry["vehicles"] & { id: string })[]>(cars).map((v) => (
                <option key={v.id} value={v.id}>
                  {carName(v)}
                </option>
              ))}
            </select>
            <input name="message" placeholder="What did they ask?" required className={box} />
            <button className={primary}>Record</button>
          </form>
        </details>
      )}
      <h2 className="mt-6 mb-2 font-semibold text-brand">Visits</h2>
      <ul className="space-y-1 text-sm">
        {rows<Appointment[]>(visits).map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2">
            {formatAccra(a.starts_at)} · {a.kind.replace("_", " ")} · {carName(a.vehicles)}{" "}
            <StatusBadge value={a.status} />
          </li>
        ))}
      </ul>
    </div>
  );
}
