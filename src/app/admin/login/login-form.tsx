"use client";

import { useActionState } from "react";
import { LogoRing } from "@/components/ui/logo-ring";
import { business } from "@/config/business";
import { signIn, type LoginState } from "../actions";

const field = "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="mt-6 space-y-4 text-left">
      {pending && (
        <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-page">
          <LogoRing name={business.name} />
          <span className="sr-only">Signing in</span>
        </div>
      )}
      <label className="block text-sm text-muted">
        Email
        <input
          className={field}
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          required
        />
      </label>
      <label className="block text-sm text-muted">
        Password
        <input
          className={field}
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="w-full rounded-full bg-brand py-3 font-semibold text-page disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
