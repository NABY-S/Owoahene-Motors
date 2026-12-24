import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { updateAppointment } from "@/features/crm/actions";
import {
  APPOINTMENT,
  assignees,
  carName,
  db,
  requireCrm,
  rows,
  type Appointment,
} from "@/features/crm/queries";
import { formatAccra } from "@/features/crm/schema";
import { box, button } from "@/features/crm/styles";

const OPEN = ["pending", "confirmed", "rescheduled"];

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; saved?: string; error?: string }>;
}) {
  const staff = await requireCrm();
  const params = await searchParams;
  const closed = params.show === "closed";
  const [result, people] = await Promise.all([
    (await db())
      .from("appointments")
      .select(APPOINTMENT)
      .in("status", closed ? ["completed", "cancelled", "no_show"] : OPEN)
      .order("starts_at", { ascending: !closed })
      .limit(100),
    assignees(),
  ]);
  const visits = rows<Appointment[]>(result);
  return (
    <>
      <h1 className="mb-1 text-2xl font-bold">Appointments</h1>
      <p className="mb-4 text-sm text-muted">
        Times are Ghana time.{" "}
        <Link className="underline" href={closed ? "?" : "?show=closed"}>
          {closed ? "Show open visits" : "Show past and cancelled"}
        </Link>
      </p>
      <Notice {...params} />
      {!visits.length && <p className="text-muted">No appointments.</p>}
      <ul className="space-y-4">
        {visits.map((a) => (
          <li key={a.id} className="rounded-xl border border-body/10 p-4">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {formatAccra(a.starts_at)} <StatusBadge value={a.status} />
            </p>
            <p className="text-sm text-muted">
              {a.kind.replace("_", " ")} · {carName(a.vehicles)} ·{" "}
              <Link className="text-brand underline" href={`/admin/customers/${a.customers.id}`}>
                {a.customers.full_name}
              </Link>{" "}
              · {a.customers.phone}
            </p>
            {a.notes && <p className="text-sm">{a.notes}</p>}
            {!closed && (
              <form
                action={updateAppointment.bind(null, a.id)}
                className="mt-2 flex flex-wrap items-center gap-2 text-sm"
              >
                {a.status === "pending" ? (
                  <>
                    <button name="action" value="confirmed" className={button}>
                      Approve
                    </button>
                    <button name="action" value="cancelled" className={button}>
                      Reject
                    </button>
                  </>
                ) : (
                  <>
                    <button name="action" value="completed" className={button}>
                      Attended
                    </button>
                    <button name="action" value="no_show" className={button}>
                      No show
                    </button>
                    <button name="action" value="cancelled" className={button}>
                      Cancel
                    </button>
                  </>
                )}
                <input
                  type="datetime-local"
                  name="starts"
                  step={1800}
                  aria-label="New date and time"
                  className={box}
                />
                <button name="action" value="reschedule" className={button}>
                  Reschedule
                </button>
                {staff.all && (
                  <>
                    <select
                      name="assigned_to"
                      aria-label="Assigned to"
                      defaultValue={a.assigned_to ?? ""}
                      key={a.assigned_to}
                      className={box}
                    >
                      <option value="">Nobody assigned</option>
                      {people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name}
                        </option>
                      ))}
                    </select>
                    <button name="action" value="assign" className={button}>
                      Assign
                    </button>
                  </>
                )}
              </form>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
