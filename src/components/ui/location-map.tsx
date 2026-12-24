import { business } from "@/config/business";

/** Live Google map of the dealership, with a directions link. No API key needed. */
export function LocationMap() {
  const place = encodeURIComponent(business.mapPlace);
  return (
    <div>
      <iframe
        title="Map showing Owoahene Motors"
        src={`https://www.google.com/maps?q=${place}&z=17&output=embed`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className="h-96 w-full rounded-2xl border-0 bg-panel"
      />
      <a
        href={`https://www.google.com/maps/dir/?api=1&destination=${place}`}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-block rounded-full bg-brand px-6 py-3 font-semibold text-page"
      >
        Get directions
      </a>
    </div>
  );
}
