import { Logo } from "@/components/ui/logo";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { business } from "@/config/business";
import { requireStaff } from "@/lib/auth/require-staff";
import { ROLE_NAMES } from "@/lib/auth/roles";
import { signOut } from "../actions";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/vehicles", label: "Vehicle inventory", permission: "inventory.manage" },
  { href: "/admin/vehicles/new", label: "Add vehicle", permission: "inventory.manage" },
  { href: "/admin/catalogue", label: "Makes and lists", permission: "inventory.manage" },
  { href: "/admin/enquiries", label: "Enquiries", permission: "crm" },
  { href: "/admin/customers", label: "Customers", permission: "crm" },
  { href: "/admin/appointments", label: "Appointments", permission: "crm" },
  { href: "/admin/reservations", label: "Reservations", permission: ["sales", "crm"] },
  { href: "/admin/sales", label: "Sales", permission: ["sales", "crm"] },
  { href: "/admin/staff", label: "Staff management", permission: "staff.manage" },
  { href: "/admin/reports", label: "Reports", permission: "reports.view" },
  { href: "/admin/content", label: "Website content", permission: "content.manage" },
  { href: "/admin/notifications", label: "Notifications" },
  { href: "/admin/audit", label: "Audit log", permission: "audit.view" },
  { href: "/admin/account", label: "Settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const { count: unread } = await (await createClient())!
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  return (
    <div className="md:flex md:min-h-screen">
      <aside className="border-body/10 bg-panel p-4 md:w-60 md:shrink-0 md:border-r">
        <Logo name={business.name} className="w-52" />
        <nav className="my-4 flex flex-wrap gap-1 md:flex-col">
          {NAV.filter(
            (n) =>
              !n.permission ||
              [n.permission]
                .flat()
                .some((want) =>
                  staff.permissions.some((p) => p === want || p.startsWith(`${want}.`)),
                ),
          ).map((n) => (
            <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 hover:bg-body/10">
              {n.label}
              {n.href === "/admin/notifications" && !!unread && (
                <span className="ml-2 rounded-full bg-brand px-2 text-xs font-bold text-page">
                  {unread}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <form action={signOut} className="text-sm text-muted">
          <p>{staff.fullName}</p>
          <p className="mb-2">{ROLE_NAMES[staff.role]}</p>
          <button className="rounded-full border border-muted/40 px-4 py-1 text-body">
            Sign out
          </button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-6">{children}</main>
    </div>
  );
}
