import { LogoRing } from "@/components/ui/logo-ring";
import type { Metadata } from "next";
import { business } from "@/config/business";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

export default function LoginPage() {
  return (
    <main className="mx-auto max-w-sm p-8 pt-12 text-center">
      <LogoRing name={business.name} />
      <h1 className="mt-6 text-2xl font-bold text-brand">Staff sign in</h1>
      <LoginForm />
    </main>
  );
}
