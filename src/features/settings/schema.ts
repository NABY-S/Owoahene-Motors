import { z } from "zod";
import { business as defaults } from "@/config/business";

export const SOCIALS = ["facebook", "instagram", "tiktok", "youtube", "snapchat"] as const;
const phone = z
  .string()
  .trim()
  .regex(/^0\d{9}$/, "Use Ghana numbers like 0241234567.");
const link = z.union([
  z.literal(""),
  z
    .string()
    .trim()
    .regex(/^https:\/\/\S+$/, "Links must start with https://"),
]);
const short = z.string().trim().max(200);

export const businessSchema = z.object({
  name: short.min(1, "Enter the business name."),
  tagline: short,
  location: short.min(1, "Enter the location."),
  phones: z.array(phone).min(1, "Enter at least one phone number.").max(4),
  whatsapp: phone,
  email: z.union([z.literal(""), z.email("Enter a valid email.")]),
  hours: z.string().trim().max(500),
  footer: z.string().trim().max(300),
  facebook: link,
  instagram: link,
  tiktok: link,
  youtube: link,
  snapchat: link,
});
export type Business = z.infer<typeof businessSchema>;

export const DEFAULT_BUSINESS: Business = {
  name: defaults.name,
  tagline: defaults.tagline,
  location: defaults.location,
  phones: [...defaults.phones],
  whatsapp: defaults.whatsapp,
  email: "",
  hours: "",
  footer: "",
  facebook: "",
  instagram: "",
  tiktok: "",
  youtube: "",
  snapchat: "",
};

/** Saved values win, but anything damaged falls back to the built-in details. */
export function mergeBusiness(saved: unknown): Business {
  const parsed = businessSchema.safeParse({ ...DEFAULT_BUSINESS, ...(saved as object | null) });
  return parsed.success ? parsed.data : DEFAULT_BUSINESS;
}
