import Link from "next/link";
import { formatAccra } from "@/features/crm/schema";
import { requirePermission } from "@/lib/auth/require-staff";
import { createClient } from "@/lib/supabase/server";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requirePermission("audit.view");
  const page = Math.max(1, Math.floor(Number((await searchParams).page)) || 1);
  const supabase = (await createClient())!;
  const [logs, staff] = await Promise.all([
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, table_name, changed_columns, created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .range((page - 1) * 50, page * 50),
    supabase.from("profiles").select("id, full_name"),
  ]);
  const names = new Map(staff.data?.map((s) => [s.id, s.full_name]));
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Audit log</h1>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-muted">
            <tr>
              {["When", "Who", "Action", "Record", "Changed"].map((h) => (
                <th key={h} className="p-2 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {logs.data?.slice(0, 50).map((l) => (
              <tr key={l.id} className="border-t border-body/10">
                <td className="p-2 whitespace-nowrap">{formatAccra(l.created_at)}</td>
                <td className="p-2">{names.get(l.actor_id) ?? "Website or system"}</td>
                <td className="p-2">{l.action}</td>
                <td className="p-2">{l.table_name}</td>
                <td className="p-2">
                  {l.changed_columns?.filter((c: string) => c !== "updated_at").join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex gap-4 text-sm text-muted">
        {page > 1 && <Link href={`?page=${page - 1}`}>← Newer</Link>}
        {(logs.data?.length ?? 0) > 50 && <Link href={`?page=${page + 1}`}>Older →</Link>}
      </div>
    </>
  );
}
