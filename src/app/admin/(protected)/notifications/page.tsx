import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formatAccra } from "@/features/crm/schema";
import { button } from "@/features/crm/styles";
import { requireStaff } from "@/lib/auth/require-staff";
import { createClient } from "@/lib/supabase/server";

/** Marks one (or all) of the signed-in person's notifications; RLS keeps it to their own. */
async function mark(id: string | null, read: boolean, open: string | null) {
  "use server";
  await requireStaff();
  const update = (await createClient())!
    .from("notifications")
    .update({ read_at: read ? new Date().toISOString() : null });
  await (id ? update.eq("id", id) : update.is("read_at", null));
  revalidatePath("/admin", "layout");
  if (open?.startsWith("/admin")) redirect(open);
}

export default async function NotificationsPage() {
  await requireStaff();
  const { data } = await (await createClient())!
    .from("notifications")
    .select("id, title, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div className="max-w-2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Notifications</h1>
        <form action={mark.bind(null, null, true, null)}>
          <button className={button}>Mark all read</button>
        </form>
      </div>
      {!data?.length && <p className="text-muted">Nothing yet.</p>}
      <ul className="space-y-2">
        {data?.map((n) => (
          <li
            key={n.id}
            className={`rounded-xl border p-3 ${n.read_at ? "border-body/10 text-muted" : "border-brand"}`}
          >
            <p>{n.title}</p>
            <p className="mb-2 text-sm text-muted">{formatAccra(n.created_at)}</p>
            <div className="flex gap-2">
              <form action={mark.bind(null, n.id, true, n.link)}>
                <button className={button}>Open</button>
              </form>
              <form action={mark.bind(null, n.id, !n.read_at, null)}>
                <button className={button}>{n.read_at ? "Mark unread" : "Mark read"}</button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
