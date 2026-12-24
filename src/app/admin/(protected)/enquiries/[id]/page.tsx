import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice } from "@/components/ui/notice";
import { addNote, updateEnquiry } from "@/features/crm/actions";
import {
  ENQUIRY,
  assignees,
  carName,
  db,
  requireCrm,
  rows,
  type Enquiry,
} from "@/features/crm/queries";
import { ENQUIRY_STATUSES, KINDS, formatAccra, type Kind } from "@/features/crm/schema";
import { box, button, primary } from "@/features/crm/styles";
import { whatsappLink } from "@/lib/format";

export default async function EnquiryPage({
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
  const enquiry = rows<Enquiry | null>(
    await supabase.from("enquiries").select(ENQUIRY).eq("id", id).maybeSingle(),
  );
  if (!enquiry) notFound();
  const [history, people] = await Promise.all([
    supabase
      .from("enquiry_activities")
      .select("id, note, created_at")
      .eq("enquiry_id", id)
      .order("created_at"),
    assignees(),
  ]);
  const c = enquiry.customers;
  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold">{c.full_name}</h1>
      <p className="mb-3 text-muted">
        {KINDS[enquiry.enquiry_type as Kind] ?? enquiry.enquiry_type} · {carName(enquiry.vehicles)}{" "}
        · {formatAccra(enquiry.created_at)}
      </p>
      <Notice {...await searchParams} />
      <div className="mb-4 flex flex-wrap gap-2">
        <a className={button} href={`tel:${c.phone}`}>
          Call {c.phone}
        </a>
        {/^0\d{9}$/.test(c.phone) && (
          <a className={button} href={whatsappLink(c.phone, `Hello ${c.full_name}, `)}>
            WhatsApp
          </a>
        )}
        {c.email && (
          <a className={button} href={`mailto:${c.email}`}>
            {c.email}
          </a>
        )}
        {staff.permissions.includes("sales.manage") && enquiry.status !== "converted" && (
          <Link className={button} href={`/admin/reservations/new?enquiry=${enquiry.id}`}>
            Reserve a car
          </Link>
        )}
        <Link className={button} href={`/admin/customers/${c.id}`}>
          Customer history
        </Link>
      </div>
      {enquiry.message && (
        <p className="mb-6 whitespace-pre-line rounded-xl bg-panel p-4">{enquiry.message}</p>
      )}

      <form
        action={updateEnquiry.bind(null, enquiry.id)}
        className="mb-6 flex flex-wrap items-end gap-3 text-sm"
      >
        <label>
          Status
          <select name="status" defaultValue={enquiry.status} className={`${box} mt-1 block`}>
            {ENQUIRY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        {staff.all && (
          <label>
            Assigned to
            <select
              name="assigned_to"
              defaultValue={enquiry.assigned_to ?? ""}
              className={`${box} mt-1 block`}
            >
              <option value="">Nobody</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Follow up on
          <input
            type="datetime-local"
            name="follow_up"
            defaultValue={enquiry.follow_up_at?.slice(0, 16)}
            className={`${box} mt-1 block`}
          />
        </label>
        <button className={primary}>Save</button>
      </form>

      <h2 className="mb-2 font-semibold text-brand">Notes and history</h2>
      <ul className="mb-3 space-y-2 text-sm">
        {rows<{ id: string; note: string; created_at: string }[]>(history).map((h) => (
          <li key={h.id} className="border-l-2 border-body/15 pl-3">
            <p className="whitespace-pre-line">{h.note}</p>
            <p className="text-muted">{formatAccra(h.created_at)}</p>
          </li>
        ))}
      </ul>
      <form action={addNote.bind(null, enquiry.id)} className="space-y-2">
        <textarea
          name="note"
          rows={2}
          required
          aria-label="New note"
          placeholder="Private note"
          className={`${box} w-full`}
        />
        <button className={button}>Add note</button>
      </form>
    </div>
  );
}
