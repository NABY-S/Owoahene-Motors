import { Notice } from "@/components/ui/notice";
import { box, button } from "@/features/crm/styles";
import { formatAccra } from "@/features/crm/schema";
import { updateStaff } from "@/features/staff/actions";
import { InviteForm, ResetButton } from "@/features/staff/forms";
import { requirePermission } from "@/lib/auth/require-staff";
import { ROLES, ROLE_NAMES, type Role } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

type Member = {
  id: string;
  full_name: string;
  email: string | null;
  is_active: boolean;
  roles: { code: Role };
};

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const me = await requirePermission("staff.manage");
  const supabase = (await createClient())!;
  const [staff, activity] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, is_active, roles(code)")
      .order("full_name"),
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, table_name, created_at")
      .not("actor_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  const members = (staff.data ?? []) as unknown as Member[];
  return (
    <div className="max-w-3xl">
      <h1 className="mb-4 text-2xl font-bold">Staff management</h1>
      <Notice {...await searchParams} />
      <InviteForm />
      <ul className="mt-6 space-y-3">
        {members.map((m) => (
          <li key={m.id} className="rounded-xl border border-body/10 p-4">
            <p className="font-semibold">
              {m.full_name} {!m.is_active && <span className="text-red-700">(deactivated)</span>}
            </p>
            <p className="mb-2 text-sm text-muted">{m.email}</p>
            {m.id === me.id ? (
              <p className="text-sm text-muted">{ROLE_NAMES[m.roles.code]} (you)</p>
            ) : (
              <div className="flex flex-wrap items-start gap-2">
                <form
                  key={`${m.roles.code}${m.is_active}`}
                  action={updateStaff.bind(null, m.id)}
                  className="flex flex-wrap gap-2"
                >
                  <select name="role" aria-label="Role" defaultValue={m.roles.code} className={box}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_NAMES[r]}
                      </option>
                    ))}
                  </select>
                  <select
                    name="active"
                    aria-label="Access"
                    defaultValue={String(m.is_active)}
                    className={box}
                  >
                    <option value="true">Active</option>
                    <option value="false">Deactivated</option>
                  </select>
                  <button className={button}>Save</button>
                </form>
                <ResetButton member={m.id} />
              </div>
            )}
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-muted">Recent activity</summary>
              <ul className="mt-1">
                {activity.data
                  ?.filter((a) => a.actor_id === m.id)
                  .slice(0, 15)
                  .map((a) => (
                    <li key={a.id}>
                      {formatAccra(a.created_at)} · {a.action.toLowerCase()} ·{" "}
                      {a.table_name.replaceAll("_", " ")}
                    </li>
                  ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}
