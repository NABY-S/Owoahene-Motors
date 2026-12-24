import type { Metadata } from "next";
import { WelcomeForm } from "@/features/staff/forms";

export const metadata: Metadata = {
  title: "Set your password",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; token?: string }>;
}) {
  const { type = "", token = "" } = await searchParams;
  return (
    <main className="mx-auto max-w-sm p-8 pt-20 text-center">
      <h1 className="text-2xl font-bold text-brand">Set your password</h1>
      <WelcomeForm type={type} token={token} />
    </main>
  );
}
