import { notFound } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatAccra } from "@/features/crm/schema";
import { box, button, primary } from "@/features/crm/styles";
import { addPayment, refundSale, voidPayment } from "@/features/sales/actions";
import { SALE, carName, db, requireSales, rows, type Sale } from "@/features/sales/queries";
import { METHODS } from "@/features/sales/schema";
import { money } from "@/lib/format";

export default async function SalePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const staff = await requireSales();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const s = rows<Sale | null>(
    await (await db()).from("sales").select(SALE).eq("id", id).maybeSingle(),
  );
  if (!s) notFound();
  const paid = s.sale_payments.reduce(
    (sum, p) => sum + (p.voided_at ? 0 : Math.round(p.amount * 100)),
    0,
  );
  const balance = (Math.round(s.selling_price * 100) - paid) / 100;
  const refunded = s.payment_status === "refunded";
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold">{carName(s.vehicles)}</h1>
      <p className="my-2 flex flex-wrap items-center gap-2 text-muted">
        Sold to {s.customers.full_name} ({s.customers.phone}) on{" "}
        {formatAccra(s.sold_at).split(",")[0]}
        <StatusBadge value={s.payment_status} />
      </p>
      <Notice {...await searchParams} />
      <dl className="my-4 grid grid-cols-3 gap-3">
        {[
          ["Price", s.selling_price],
          ["Collected", paid / 100],
          ["Balance", refunded ? 0 : balance],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-panel p-3">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-bold text-brand">{money(Number(value), s.currency)}</dd>
          </div>
        ))}
      </dl>
      {s.notes && <p className="mb-4 whitespace-pre-line text-sm">{s.notes}</p>}

      <h2 className="mb-2 font-semibold text-brand">Payments</h2>
      {!s.sale_payments.length && <p className="text-sm text-muted">None yet.</p>}
      <ul className="mb-4 space-y-2 text-sm">
        {[...s.sale_payments]
          .sort((a, b) => a.paid_at.localeCompare(b.paid_at))
          .map((p) => (
            <li key={p.id} className="border-b border-body/10 pb-2">
              <span className={p.voided_at ? "line-through" : ""}>
                {money(p.amount, s.currency)} · {METHODS[p.method as keyof typeof METHODS]} ·{" "}
                {formatAccra(p.paid_at)}
                {p.transaction_reference && ` · ${p.transaction_reference}`}
              </span>
              {p.voided_at ? (
                <span className="text-muted"> Voided: {p.void_reason}</span>
              ) : (
                staff.manage && (
                  <details>
                    <summary className="cursor-pointer text-muted">Void this entry</summary>
                    <form
                      action={voidPayment.bind(null, s.id, p.id)}
                      className="mt-1 flex flex-wrap gap-2"
                    >
                      <input name="reason" required placeholder="Reason" className={box} />
                      <button className={button}>Void payment</button>
                    </form>
                  </details>
                )
              )}
            </li>
          ))}
      </ul>

      {staff.manage && !refunded && (
        <>
          {balance > 0 && (
            <form
              key={paid}
              action={addPayment.bind(null, s.id)}
              className="mb-6 flex flex-wrap gap-2"
            >
              <input
                name="amount"
                inputMode="decimal"
                required
                placeholder="Amount received"
                aria-label="Amount"
                className={box}
              />
              <select name="method" aria-label="Payment method" className={box}>
                {Object.entries(METHODS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                name="reference"
                placeholder="Transaction reference"
                aria-label="Transaction reference"
                className={box}
              />
              <button className={primary}>Add payment</button>
            </form>
          )}
          <details>
            <summary className="cursor-pointer text-red-700">Refund or reverse this sale</summary>
            <form action={refundSale.bind(null, s.id)} className="mt-2 space-y-2 text-sm">
              <p className="text-muted">
                The record stays, and the car goes back on sale. Return any money to the customer
                yourself.
              </p>
              <input name="reason" required placeholder="Reason" className={`${box} w-full`} />
              <label className="flex gap-2">
                <input type="checkbox" name="confirm" required /> I confirm this sale is being
                reversed
              </label>
              <button className={button}>Refund sale</button>
            </form>
          </details>
        </>
      )}
    </div>
  );
}
