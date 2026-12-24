import type { Metadata } from "next";
import { LocationMap } from "@/components/ui/location-map";
import { RequestForm } from "@/features/crm/request-form";
import { getBusiness } from "@/features/settings/business";
import { toInternationalGh } from "@/lib/format";

export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage() {
  const business = await getBusiness();
  return (
    <>
      <h1 className="mb-4 text-3xl font-bold">Contact us</h1>
      <p className="mb-4 text-muted">{business.location}</p>
      <ul className="space-y-2 text-xl">
        {business.phones.map((phone) => (
          <li key={phone}>
            <a className="text-brand" href={`tel:+${toInternationalGh(phone)}`}>
              {phone}
            </a>
          </li>
        ))}
      </ul>
      {business.email && (
        <p className="mt-3">
          <a className="text-brand underline" href={`mailto:${business.email}`}>
            {business.email}
          </a>
        </p>
      )}
      {business.hours && <p className="mt-3 whitespace-pre-line text-muted">{business.hours}</p>}
      <section className="mt-8">
        <h2 className="mb-3 text-xl font-bold">Find us</h2>
        <LocationMap />
      </section>
      <section className="mt-8 max-w-lg">
        <h2 className="mb-3 text-xl font-bold">Send us a message</h2>
        <RequestForm kind="general" />
      </section>
    </>
  );
}
