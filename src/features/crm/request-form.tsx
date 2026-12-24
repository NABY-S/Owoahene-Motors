"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { Kind } from "./schema";
import { submitRequest, type RequestState } from "./submit";

const box = "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body";

export function RequestForm({ kind, vehicleId = "" }: { kind: Kind; vehicleId?: string }) {
  const [state, action, pending] = useActionState<RequestState, FormData>(submitRequest, {});
  const v = state.values ?? {};
  if (state.sent) {
    return (
      <p role="status" className="rounded-xl bg-emerald-500/15 p-4 text-emerald-700">
        Thank you. We have your request and will contact you.
        {kind !== "general" && " Your visit is not confirmed until we call."}
      </p>
    );
  }
  return (
    <form key={state.attempt ?? 0} action={action} className="space-y-3 text-sm text-muted">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="vehicle" value={vehicleId} />
      <input
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />
      <label className="block">
        Your name
        <input
          name="full_name"
          autoComplete="name"
          required
          defaultValue={v.full_name}
          className={box}
        />
      </label>
      <label className="block">
        Phone
        <input
          name="phone"
          type="tel"
          autoComplete="tel"
          required
          defaultValue={v.phone}
          className={box}
        />
      </label>
      <label className="block">
        Email (optional)
        <input
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={v.email}
          className={box}
        />
      </label>
      {kind !== "general" && (
        <label className="block">
          Preferred date and time (Monday to Saturday, 8:00 to 16:00)
          <input
            name="starts"
            type="datetime-local"
            step={1800}
            required
            defaultValue={v.starts}
            className={box}
          />
        </label>
      )}
      <label className="block">
        Message{kind !== "general" && " (optional)"}
        <textarea
          name="message"
          rows={3}
          maxLength={2000}
          defaultValue={v.message}
          className={box}
        />
      </label>
      <label className="flex gap-2">
        <input type="checkbox" name="consent" required defaultChecked={v.consent === "on"} />
        <span>
          You may use these details to contact me.{" "}
          <Link href="/privacy" className="underline">
            Privacy
          </Link>
        </span>
      </label>
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="rounded-full bg-brand px-6 py-2 font-semibold text-page disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send request"}
      </button>
    </form>
  );
}
