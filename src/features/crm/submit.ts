"use server";

import { sendPendingEmails } from "@/lib/email";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { createServiceClient } from "@/lib/supabase/admin";
import { accraToIso, request } from "./schema";

export type RequestState = {
  sent?: boolean;
  error?: string;
  values?: Record<string, string>;
  attempt?: number;
};

export async function submitRequest(previous: RequestState, form: FormData): Promise<RequestState> {
  const values = Object.fromEntries(
    [
      "full_name",
      "phone",
      "email",
      "message",
      "starts",
      "kind",
      "vehicle",
      "consent",
      "website",
    ].map((key) => [key, String(form.get(key) ?? "")]),
  );
  const fail = (error: string) => ({ error, values, attempt: (previous.attempt ?? 0) + 1 });
  // Hidden field that people never see; bots tend to fill it in.
  if (values.website) return { sent: true };
  const parsed = request.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const data = parsed.data;
  if (data.kind === "general" && !data.message) return fail("Write a short message.");

  const client = createServiceClient();
  if (!client) return fail("Online requests are not available yet. Please call us.");
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const { error } = await client.rpc("submit_request", {
    kind: data.kind,
    full_name: data.full_name,
    phone: data.phone,
    email: data.email,
    message: data.message,
    vehicle: data.vehicle,
    starts: data.kind === "general" ? null : accraToIso(values.starts ?? ""),
    // Stored only as a hash, for rate limiting.
    ip: createHash("sha256").update(forwarded).digest("hex"),
  });
  if (error) {
    if (error.code === "P0001") return fail(error.message);
    console.error(error.message);
    return fail("We could not send that. Please call us.");
  }
  after(() => sendPendingEmails().catch((e) => console.error(e)));
  return { sent: true };
}
