import "server-only";
import { env } from "@/lib/env";
import { createServiceClient } from "@/lib/supabase/admin";

type Pending = {
  id: string;
  title: string;
  link: string | null;
  profiles: { email: string | null; email_notifications: boolean; is_active: boolean };
};

/** Sends waiting notification emails through Resend, if it is configured. */
export async function sendPendingEmails() {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const client = createServiceClient();
  if (!key || !from || !client) return 0;
  const { data } = await client
    .from("notifications")
    .select("id, title, link, profiles!inner(email, email_notifications, is_active)")
    .is("emailed_at", null)
    .eq("profiles.email_notifications", true)
    .gte("created_at", new Date(Date.now() - 864e5).toISOString())
    .limit(20);
  let sent = 0;
  for (const n of (data ?? []) as unknown as Pending[]) {
    if (!n.profiles.email || !n.profiles.is_active) continue;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from,
        to: n.profiles.email,
        subject: n.title,
        text: `${n.title}\n\n${env.NEXT_PUBLIC_SITE_URL}${n.link ?? "/admin/notifications"}`,
      }),
    });
    if (!response.ok) continue;
    await client
      .from("notifications")
      .update({ emailed_at: new Date().toISOString() })
      .eq("id", n.id);
    sent++;
  }
  return sent;
}
