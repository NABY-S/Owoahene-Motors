import type { Metadata } from "next";
import Link from "next/link";
import { SaveButtons, SyncSaved } from "@/features/showroom/buttons";
import { isId } from "@/features/showroom/filters";
import { getByIds, title, type Vehicle } from "@/features/showroom/queries";
import { km } from "@/features/showroom/vehicle-card";
import { money } from "@/lib/format";

export const metadata: Metadata = { title: "Compare cars", robots: { index: false } };
export const dynamic = "force-dynamic";

const ROWS: [string, (v: Vehicle) => string | number | null | undefined][] = [
  ["Price", (v) => money(v.price, v.currency)],
  ["Year", (v) => v.year],
  ["Mileage", (v) => km(v.mileage_km)],
  ["Condition", (v) => v.vehicle_conditions?.name],
  ["Body type", (v) => v.vehicle_body_types?.name],
  ["Fuel", (v) => v.fuel_types?.name],
  ["Transmission", (v) => v.transmission_types?.name],
  ["Drivetrain", (v) => v.drivetrain_types?.name],
  ["Engine (cc)", (v) => v.engine_cc],
  ["Horsepower", (v) => v.horsepower],
  ["Seats", (v) => v.seats],
  ["Availability", (v) => v.status.replace("_", " ")],
];

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const shown = (await searchParams).ids ?? "";
  const vehicles = await getByIds(String(shown).split(",").filter(isId).slice(0, 3));
  return (
    <>
      <SyncSaved list="compare" shown={shown} />
      <h1 className="mb-4 text-3xl font-bold">Compare cars</h1>
      {vehicles.length === 0 ? (
        <p className="text-muted">Tap “Compare” on up to three cars to see them side by side.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] table-fixed text-left text-sm">
            <thead>
              <tr>
                <th className="w-28" />
                {vehicles.map((v) => (
                  <th key={v.id} className="p-2 align-top">
                    {v.photos[0] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={v.photos[0].url}
                        alt=""
                        className="mb-2 aspect-[4/3] w-full rounded-lg object-cover"
                      />
                    )}
                    <Link className="text-brand" href={`/vehicles/${v.slug}`}>
                      {title(v)}
                    </Link>
                    <div className="mt-2 font-normal">
                      <SaveButtons id={v.id} />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, value]) => (
                <tr key={label} className="border-t border-body/10">
                  <th className="p-2 font-normal text-muted">{label}</th>
                  {vehicles.map((v) => (
                    <td key={v.id} className="p-2 capitalize">
                      {value(v) ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
