"use client";

import { useActionState } from "react";
import { box, button, primary } from "@/features/crm/styles";
import { ROLES, ROLE_NAMES } from "@/lib/auth/roles";
import {
  acceptLink,
  changePassword,
  inviteStaff,
  resetLink,
  type LinkState,
  type PasswordState,
} from "./actions";

function OneTimeLink({ state }: { state: LinkState }) {
  if (state.error)
    return (
      <p role="alert" className="text-red-700">
        {state.error}
      </p>
    );
  if (!state.link) return null;
  return (
    <div className="rounded-xl border border-brand p-3 text-sm">
      <p className="mb-1">Send this link to {state.who} only. It works once and expires.</p>
      <input
        readOnly
        value={state.link}
        aria-label="One-time link"
        onFocus={(e) => e.target.select()}
        className={`${box} w-full`}
      />
    </div>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState<LinkState, FormData>(inviteStaff, {});
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap gap-2">
        <input name="name" placeholder="Full name" required className={box} />
        <input name="email" type="email" placeholder="Email" required className={box} />
        <select name="role" aria-label="Role" defaultValue="sales_rep" className={box}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_NAMES[r]}
            </option>
          ))}
        </select>
        <button disabled={pending} className={primary}>
          Invite
        </button>
      </form>
      <OneTimeLink state={state} />
    </div>
  );
}

export function ResetButton({ member }: { member: string }) {
  const [state, action, pending] = useActionState<LinkState>(resetLink.bind(null, member), {});
  return (
    <form action={action} className="space-y-2">
      <button disabled={pending} className={button}>
        Password link
      </button>
      <OneTimeLink state={state} />
    </form>
  );
}

export function WelcomeForm({ type, token }: { type: string; token: string }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(acceptLink, {});
  return (
    <form action={action} className="mt-6 space-y-3 text-left">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="token" value={token} />
      <label className="block text-sm text-muted">
        New password (12 characters or more)
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          required
          className={`${box} mt-1 w-full text-body`}
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button disabled={pending} className={`${primary} w-full`}>
        Set password and sign in
      </button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, {});
  return (
    <form action={action} className="space-y-2">
      <input
        name="current"
        type="password"
        autoComplete="current-password"
        placeholder="Current password"
        required
        className={`${box} w-full`}
      />
      <input
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="New password"
        minLength={12}
        required
        className={`${box} w-full`}
      />
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      {state.saved && (
        <p role="status" className="text-emerald-700">
          Password changed.
        </p>
      )}
      <button disabled={pending} className={primary}>
        Change password
      </button>
    </form>
  );
}
