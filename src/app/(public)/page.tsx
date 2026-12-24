import { BrandSlider } from "@/features/showroom/brand-slider";
import { LocationMap } from "@/components/ui/location-map";
import Image from "next/image";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button-link";
import { getBusiness } from "@/features/settings/business";
import { choices, homeContent, latestVehicles } from "@/features/showroom/queries";
import { SearchForm } from "@/features/showroom/search-form";
import { VehicleGrid } from "@/features/showroom/vehicle-card";
import { whatsappLink } from "@/lib/format";

export const dynamic = "force-dynamic";

const REASONS = [
  ["Quality vehicles", "Brand-new models and carefully selected used cars."],
  ["Competitive pricing", "Clear prices, so you know where you stand."],
  ["Customer service", "Our team helps you find the car that fits."],
  ["Easy buying", "View, test drive and buy without the stress."],
];

const HERO_PHOTOS: [string, string][] = [
  ["/images/brand/showroom.jpg", "Red Range Rover Sport at our showroom"],
  ["/images/vehicles/porsche-panamera.jpg", "Porsche Panamera"],
  ["/images/vehicles/range-rover-sport-rear.jpg", "Rear of a Range Rover Sport"],
];

const chip = "rounded-full border border-body/15 px-5 py-2 hover:border-brand";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-14">
      <h2 className="mb-4 text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default async function HomePage() {
  const [business, options, featured, latest, content] = await Promise.all([
    getBusiness(),
    choices(),
    latestVehicles(true, 3),
    latestVehicles(false),
    homeContent(),
  ]);
  const { text, testimonials } = content;
  return (
    <>
      {(text.banner || text.bannerImage) && (
        <aside className="mb-8 overflow-hidden rounded-2xl border border-brand text-center">
          {text.bannerImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={text.bannerImage}
              alt={text.banner || "Promotion"}
              className="max-h-64 w-full object-cover"
            />
          )}
          {text.banner && <p className="p-3 font-semibold text-brand">{text.banner}</p>}
        </aside>
      )}
      <h1 className="sr-only">{business.name}</h1>
      {text.heroImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={text.heroImage}
          alt={business.name}
          className="max-h-[34rem] w-full rounded-2xl object-cover"
        />
      ) : (
        <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2" aria-label="Photos">
          {HERO_PHOTOS.map(([src, alt]) => (
            <div
              key={src}
              className="relative aspect-[4/5] w-[85%] shrink-0 snap-center overflow-hidden rounded-2xl sm:w-[48%] md:w-[calc((100%-1.5rem)/3)]"
            >
              <Image
                src={src}
                alt={alt}
                fill
                priority
                sizes="(min-width: 768px) 33vw, 85vw"
                className="object-cover"
              />
            </div>
          ))}
        </div>
      )}

      <BrandSlider makes={options.make} />

      <Section title="Find your car">
        <SearchForm choices={options} compact />
      </Section>
      {featured.length > 0 && (
        <Section title="Featured cars">
          <VehicleGrid vehicles={featured} />
        </Section>
      )}
      {latest.length > 0 && (
        <Section title="Latest arrivals">
          <VehicleGrid vehicles={latest} />
        </Section>
      )}
      {options.body.length > 0 && (
        <Section title="Shop by type">
          <div className="flex flex-wrap gap-3">
            {options.body.map((b) => (
              <Link key={b.id} className={chip} href={`/vehicles?body=${b.id}`}>
                {b.name}
              </Link>
            ))}
          </div>
        </Section>
      )}

      <Section title="About us">
        <p className="mb-2 text-sm tracking-[0.3em] text-brand uppercase">{business.tagline}</p>
        <h3 className="mb-2 text-xl font-bold">
          {text.heroTitle || "Kumasi’s trusted car dealership"}
        </h3>
        <p className="mb-3 max-w-3xl text-muted">
          {text.heroText ||
            `Brand-new models and carefully selected used cars at ${business.location}.`}
        </p>
        <p className="mb-6 max-w-3xl whitespace-pre-line text-muted">
          {text.about ||
            "We sell reliable vehicles, from fuel-saving sedans to rugged SUVs and powerful 4x4s, to drivers in Kumasi and beyond."}
        </p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/vehicles">Browse cars</ButtonLink>
          <ButtonLink
            href={whatsappLink(business.whatsapp, "Hello, I am interested in a vehicle.")}
            variant="outline"
          >
            Chat on WhatsApp
          </ButtonLink>
        </div>
      </Section>
      <Section title="Why choose us">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {REASONS.map(([heading, body]) => (
            <div key={heading} className="rounded-2xl bg-panel p-5">
              <h3 className="mb-1 font-semibold text-brand">{heading}</h3>
              <p className="text-sm text-muted">{body}</p>
            </div>
          ))}
        </div>
      </Section>
      {testimonials.length > 0 && (
        <Section title="What customers say">
          <div className="grid gap-4 md:grid-cols-3">
            {testimonials.map((t) => (
              <blockquote key={t.id} className="rounded-2xl bg-panel p-5">
                <p className="mb-2">{t.quote}</p>
                <footer className="text-sm text-muted">{t.customer_name}</footer>
              </blockquote>
            ))}
          </div>
        </Section>
      )}

      <Section title="Visit us">
        <p className="mb-3 text-muted">
          {business.location} ·{" "}
          <Link href="/contact" className="text-brand underline">
            Contact details
          </Link>
        </p>
        <LocationMap />
      </Section>
    </>
  );
}
