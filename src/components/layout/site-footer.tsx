import { getBusiness } from "@/features/settings/business";
import { SOCIALS } from "@/features/settings/schema";

export async function SiteFooter() {
  const business = await getBusiness();
  return (
    <footer className="space-y-2 border-t border-body/10 p-6 text-center text-sm text-muted">
      <p>
        {business.name} · {business.location} · {business.phones.join(" | ")}
      </p>
      {business.footer && <p>{business.footer}</p>}
      <p className="flex flex-wrap justify-center gap-4 capitalize">
        {SOCIALS.filter((s) => business[s]).map((s) => (
          <a key={s} href={business[s]} target="_blank" rel="noreferrer" className="underline">
            {s}
          </a>
        ))}
        <a href="/privacy" className="underline">
          Privacy
        </a>
      </p>
    </footer>
  );
}
