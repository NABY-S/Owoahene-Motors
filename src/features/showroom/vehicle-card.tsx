import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { money } from "@/lib/format";
import { SaveButtons } from "./buttons";
import { title, type Vehicle } from "./queries";

export const km = (value: number | null) =>
  value === null ? null : `${value.toLocaleString("en-GH")} km`;

export function VehicleCard({ vehicle: v }: { vehicle: Vehicle }) {
  const photo = v.photos[0];
  const facts = [
    km(v.mileage_km),
    v.transmission_types?.name,
    v.fuel_types?.name,
    v.vehicle_conditions?.name,
  ].filter(Boolean);
  return (
    <article className="overflow-hidden rounded-2xl border border-body/10 bg-panel">
      <Link href={`/vehicles/${v.slug}`} className="block">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo.url}
            alt={title(v)}
            loading="lazy"
            className="aspect-[4/3] w-full object-cover"
          />
        ) : (
          <div className="grid aspect-[4/3] place-items-center bg-body/5 text-muted">
            Photos coming soon
          </div>
        )}
        <div className="space-y-2 p-4 pb-2">
          <h3 className="font-semibold">{title(v)}</h3>
          <p className="text-xl font-bold text-brand">{money(v.price, v.currency)}</p>
          <p className="text-sm text-muted">{facts.join(" · ")}</p>
          <StatusBadge value={v.status} />
        </div>
      </Link>
      <div className="p-4 pt-2">
        <SaveButtons id={v.id} />
      </div>
    </article>
  );
}

export function VehicleGrid({ vehicles }: { vehicles: Vehicle[] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {vehicles.map((v) => (
        <VehicleCard key={v.id} vehicle={v} />
      ))}
    </div>
  );
}
