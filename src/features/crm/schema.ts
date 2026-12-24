import { z } from "zod";

export const ENQUIRY_STATUSES = [
  "new",
  "contacted",
  "interested",
  "viewing_scheduled",
  "negotiation",
  "converted",
  "not_interested",
  "closed",
] as const;
export const APPOINTMENT_STATUSES = [
  "pending",
  "confirmed",
  "rescheduled",
  "completed",
  "cancelled",
  "no_show",
] as const;
export const KINDS = { general: "General", viewing: "Viewing", test_drive: "Test drive" } as const;
export type Kind = keyof typeof KINDS;

/** Ghana numbers become 0XXXXXXXXX so the same person matches; others keep their + prefix. */
export function normalisePhone(input: string) {
  const compact = input.replace(/[\s()-]/g, "");
  const local = compact.replace(/^(\+?233)/, "0");
  if (/^0\d{9}$/.test(local)) return local;
  return /^\+\d{8,15}$/.test(compact) ? compact : null;
}

/** Accra is UTC+0 all year, so a local date and time is already UTC. */
export function accraToIso(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export const formatAccra = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Accra",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));

export const person = z.object({
  full_name: z.string().trim().min(2, "Enter your name.").max(120),
  phone: z.string().transform((value, ctx) => {
    const phone = normalisePhone(value);
    if (phone) return phone;
    ctx.addIssue({ code: "custom", message: "Enter a valid phone number." });
    return z.NEVER;
  }),
  email: z
    .union([z.literal(""), z.email("Enter a valid email or leave it empty.")])
    .transform((v) => v || null),
});

export const request = person.extend({
  kind: z.enum(["general", "viewing", "test_drive"]),
  message: z.string().trim().max(2000, "Your message is too long."),
  vehicle: z.union([z.literal(""), z.uuid()]).transform((v) => v || null),
  consent: z.literal("on", { error: "Please tick the box so we can contact you." }),
});
