import { Notice } from "@/components/ui/notice";
import {
  addTestimonial,
  changeTestimonial,
  saveBusiness,
  saveHomepage,
  setFeatured,
} from "@/features/content/actions";
import { box, button, primary } from "@/features/crm/styles";
import { SOCIALS, mergeBusiness } from "@/features/settings/schema";
import { requirePermission } from "@/lib/auth/require-staff";
import { createClient } from "@/lib/supabase/server";

const wide = `${box} mt-1 block w-full text-body`;

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requirePermission("content.manage");
  const supabase = (await createClient())!;
  const [settings, home, testimonials, cars] = await Promise.all([
    supabase.from("site_settings").select("value").eq("key", "business").maybeSingle(),
    supabase.from("website_content").select("value").eq("key", "home").maybeSingle(),
    supabase
      .from("testimonials")
      .select("id, customer_name, quote, is_published")
      .order("created_at"),
    supabase
      .from("vehicles")
      .select("id, reference, year, is_featured, vehicle_models(name, vehicle_brands(name))")
      .eq("publication_status", "published")
      .not("status", "in", "(sold,archived)")
      .order("reference"),
  ]);
  const b = mergeBusiness(settings.data?.value);
  const text = (home.data?.value ?? {}) as Record<string, string>;
  const input = (name: string, label: string, value: string) => (
    <label key={name} className="block text-sm text-muted capitalize">
      {label}
      <input name={name} defaultValue={value} className={wide} />
    </label>
  );
  const area = (name: string, label: string, value: string) => (
    <label className="block text-sm text-muted">
      {label}
      <textarea name={name} rows={3} defaultValue={value} className={wide} />
    </label>
  );

  return (
    <div className="max-w-2xl space-y-10">
      <div>
        <h1 className="mb-2 text-2xl font-bold">Website content</h1>
        <Notice {...await searchParams} />
      </div>
      <form key={JSON.stringify(b)} action={saveBusiness} className="space-y-3">
        <h2 className="font-semibold text-brand">Business details</h2>
        {input("name", "Business name", b.name)}
        {input("tagline", "Tagline", b.tagline)}
        {input("location", "Location", b.location)}
        {input("phones", "Phone numbers (separate with commas)", b.phones.join(", "))}
        {input("whatsapp", "WhatsApp number", b.whatsapp)}
        {input("email", "Email", b.email)}
        {area("hours", "Business hours", b.hours)}
        {input("footer", "Extra footer line", b.footer)}
        {SOCIALS.map((s) => input(s, `${s} link`, b[s]))}
        <button className={primary}>Save details</button>
      </form>

      <form key={JSON.stringify(text)} action={saveHomepage} className="space-y-3">
        <h2 className="font-semibold text-brand">Home page</h2>
        <p className="text-sm text-muted">Empty boxes use the standard wording.</p>
        {input("heroTitle", "About us: headline", text.heroTitle ?? "")}
        {area("heroText", "About us: opening line", text.heroText ?? "")}
        {area("about", "About us", text.about ?? "")}
        {input("banner", "Promotion banner text", text.banner ?? "")}
        {(["heroImage", "bannerImage"] as const).map((key) => (
          <div key={key} className="text-sm text-muted">
            <label className="block">
              {key === "heroImage" ? "Main photo" : "Banner photo"}
              <input
                type="file"
                name={key}
                accept="image/jpeg,image/png,image/webp"
                className="mt-1 block"
              />
            </label>
            {text[key] && (
              <label className="mt-1 flex gap-2">
                <input type="checkbox" name={`remove_${key}`} /> Remove the current photo
              </label>
            )}
          </div>
        ))}
        <button className={primary}>Save home page</button>
      </form>

      <section>
        <h2 className="mb-2 font-semibold text-brand">Testimonials</h2>
        <p className="mb-2 text-sm text-muted">
          Only add words a real customer gave you permission to use.
        </p>
        {testimonials.data?.map((t) => (
          <form
            key={t.id}
            action={changeTestimonial.bind(null, t.id)}
            className="mb-2 rounded-xl bg-panel p-3 text-sm"
          >
            <p>{t.quote}</p>
            <p className="mb-2 text-muted">
              {t.customer_name} · {t.is_published ? "On the website" : "Hidden"}
            </p>
            <button name="action" value={t.is_published ? "hide" : "show"} className={button}>
              {t.is_published ? "Hide" : "Publish"}
            </button>{" "}
            <button name="action" value="delete" className={button}>
              Delete
            </button>
          </form>
        ))}
        <form action={addTestimonial} className="space-y-2">
          <input
            name="customer_name"
            placeholder="Customer name"
            required
            className={`${box} w-full`}
          />
          <textarea
            name="quote"
            rows={2}
            placeholder="What they said"
            required
            className={`${box} w-full`}
          />
          <button className={button}>Add testimonial</button>
        </form>
      </section>

      <section>
        <h2 className="mb-2 font-semibold text-brand">Featured cars</h2>
        {!cars.data?.length && <p className="text-sm text-muted">No published cars yet.</p>}
        {(
          cars.data as unknown as
            | {
                id: string;
                reference: string;
                year: number;
                is_featured: boolean;
                vehicle_models: { name: string; vehicle_brands: { name: string } };
              }[]
            | null
        )?.map((v) => (
          <form
            key={v.id}
            action={setFeatured.bind(null, v.id, !v.is_featured)}
            className="flex justify-between gap-3 border-b border-body/10 py-2 text-sm"
          >
            <span>
              {v.is_featured && "★ "}
              {v.year} {v.vehicle_models.vehicle_brands.name} {v.vehicle_models.name} ({v.reference}
              )
            </span>
            <button className={button}>{v.is_featured ? "Remove" : "Feature"}</button>
          </form>
        ))}
      </section>
    </div>
  );
}
