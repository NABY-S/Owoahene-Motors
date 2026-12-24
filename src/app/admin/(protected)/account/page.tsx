import { Notice } from "@/components/ui/notice";
import { primary } from "@/features/crm/styles";
import { setEmailAlerts } from "@/features/staff/actions";
import { PasswordForm } from "@/features/staff/forms";
import { requireStaff } from "@/lib/auth/require-staff";
import { createClient } from "@/lib/supabase/server";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const staff = await requireStaff();
  const { data } = await (await createClient())!
    .from("profiles")
    .select("email_notifications")
    .eq("id", staff.id)
    .single();
  return (
    <div className="max-w-sm space-y-8">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Notice {...await searchParams} />
      <form key={String(data?.email_notifications)} action={setEmailAlerts} className="space-y-2">
        <h2 className="font-semibold text-brand">Email notifications</h2>
        <label className="flex gap-2">
          <input type="checkbox" name="wanted" defaultChecked={data?.email_notifications} />
          Also email my notifications to me
        </label>
        <p className="text-sm text-muted">
          {process.env.RESEND_API_KEY
            ? "Email sending is set up."
            : "Email sending is not set up on the server yet."}
        </p>
        <button className={primary}>Save</button>
      </form>
      <section>
        <h2 className="mb-2 font-semibold text-brand">Password</h2>
        <PasswordForm />
      </section>
    </div>
  );
}
