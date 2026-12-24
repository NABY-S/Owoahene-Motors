import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button-link";
import { StatusBadge } from "@/components/ui/status-badge";
import { getBusiness } from "@/features/settings/business";
import { RecordView } from "@/features/showroom/record-view";
import { RequestForm } from "@/features/crm/request-form";
import { Gallery, SaveButtons, ShareButtons } from "@/features/showroom/buttons";
import { getBySlug, similarVehicles, title } from "@/features/showroom/queries";
import { VehicleGrid, km } from "@/features/showroom/vehicle-card";
import { env } from "@/lib/env";
import { money, toInternationalGh, whatsappLink } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const v = await getBySlug(slug);
  const business = await getBusiness();
  if (!v) return { title: "Car not found" };
  const heading = v.seo_title || title(v);
  const description =
    v.seo_description || v.short_description || `${title(v)} at ${business.name}, Kumasi.`;
  const url = `${env.NEXT_PUBLIC_SITE_URL}/vehicles/${v.slug}`;
  return {
    title: heading,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: heading,
      description,
      url,
      images: v.photos.length ? [`${url}/photo`] : [],
    },
  };
}

export default async function VehiclePage({ params }: Props) {
  const { slug } = await params;
  const v = await getBySlug(slug);
  if (!v) notFound();
  const [similar, business] = await Promise.all([similarVehicles(v), getBusiness()]);
  const sold = v.status === "sold";
  const ask = (what: string) =>
    whatsappLink(
      business.whatsapp,
      `Hello, ${what} the ${title(v)} (ref ${v.reference}). ${env.NEXT_PUBLIC_SITE_URL}/vehicles/${v.slug}`,
    );

  const specs: [string, string | number | null | undefined][] = [
    ["Condition", v.vehicle_conditions?.name],
    ["Mileage", km(v.mileage_km)],
    ["Body type", v.vehicle_body_types?.name],
    ["Fuel", v.fuel_types?.name],
    ["Transmission", v.transmission_types?.name],
    ["Drivetrain", v.drivetrain_types?.name],
    ["Engine", v.engine_cc ? `${v.engine_cc} cc` : null],
    ["Engine layout", v.engine_configuration],
    ["Cylinders", v.cylinders],
    ["Horsepower", v.horsepower],
    ["Torque", v.torque_nm ? `${v.torque_nm} Nm` : null],
    ["Seats", v.seats],
    ["Doors", v.doors],
    ["Steering", v.steering ? `${v.steering}-hand drive` : null],
    ["Exterior colour", v.exterior?.name],
    ["Interior colour", v.interior?.name],
    ["Upholstery", v.upholstery],
    ["Registration", v.registration_status],
    ["Imported from", v.import_origin],
    ["Customs", v.customs_status],
    ["Exterior condition", v.exterior_condition],
    ["Interior condition", v.interior_condition],
    ["Mechanical condition", v.mechanical_condition],
  ];
  const features = v.vehicle_feature_assignments.flatMap((a) => a.vehicle_features?.name ?? []);

  return (
    <>
      <RecordView id={v.id} />
      <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
        <Gallery photos={v.photos} title={title(v)} />
        <div className="space-y-4">
          <h1 className="text-3xl font-bold">{title(v)}</h1>
          {v.headline && <p className="text-muted">{v.headline}</p>}
          <p className="text-3xl font-bold text-brand">
            {money(v.price, v.currency)}
            {v.previous_price !== null && v.previous_price > v.price && (
              <s className="ml-3 text-lg font-normal text-muted">
                {money(v.previous_price, v.currency)}
              </s>
            )}
          </p>
          {v.is_negotiable && <p className="text-sm text-muted">Price negotiable</p>}
          <p className="flex items-center gap-2 text-sm text-muted">
            <StatusBadge value={v.status} /> Ref {v.reference}
          </p>
          {sold ? (
            <p>This car has been sold. See similar cars below.</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              <ButtonLink href={ask("I am interested in")}>Ask on WhatsApp</ButtonLink>
              <ButtonLink href={`tel:+${toInternationalGh(business.phones[0]!)}`} variant="outline">
                Call us
              </ButtonLink>
            </div>
          )}
          {v.status === "available" &&
            (
              [
                ["general", "Send an enquiry"],
                ["viewing", "Request a viewing"],
                ["test_drive", "Request a test drive"],
              ] as const
            ).map(([kind, label]) => (
              <details key={kind} name="request" className="rounded-xl border border-body/10 p-3">
                <summary className="cursor-pointer font-semibold">{label}</summary>
                <div className="mt-3">
                  <RequestForm kind={kind} vehicleId={v.id} />
                </div>
              </details>
            ))}
          <div className="flex flex-wrap gap-2">
            <SaveButtons id={v.id} />
            <ShareButtons title={title(v)} />
          </div>
        </div>
      </div>

      <section className="mt-10">
        <h2 className="mb-3 text-xl font-bold">Specifications</h2>
        <dl className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {specs
            .filter(([, value]) => value !== null && value !== undefined && value !== "")
            .map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-b border-body/10 py-2">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ))}
        </dl>
      </section>
      {features.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-bold">Features</h2>
          <ul className="flex flex-wrap gap-2">
            {features.map((f) => (
              <li key={f} className="rounded-full bg-panel px-3 py-1 text-sm">
                {f}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(v.description || v.short_description) && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-bold">Description</h2>
          <p className="whitespace-pre-line text-muted">{v.description || v.short_description}</p>
        </section>
      )}
      {v.video_url?.startsWith("https://") && (
        <p className="mt-6">
          <a className="text-brand underline" href={v.video_url} target="_blank" rel="noreferrer">
            Watch the video walkaround
          </a>
        </p>
      )}
      {similar.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-bold">Similar cars</h2>
          <VehicleGrid vehicles={similar} />
        </section>
      )}
    </>
  );
}
