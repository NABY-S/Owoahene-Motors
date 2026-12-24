import type { Metadata } from "next";
import { SyncSaved } from "@/features/showroom/buttons";
import { isId } from "@/features/showroom/filters";
import { getByIds } from "@/features/showroom/queries";
import { VehicleGrid } from "@/features/showroom/vehicle-card";

export const metadata: Metadata = { title: "Saved cars", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function FavouritesPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string }>;
}) {
  const shown = (await searchParams).ids ?? "";
  const vehicles = await getByIds(String(shown).split(",").filter(isId).slice(0, 50));
  return (
    <>
      <SyncSaved list="favourites" shown={shown} />
      <h1 className="mb-4 text-3xl font-bold">Saved cars</h1>
      {vehicles.length ? (
        <VehicleGrid vehicles={vehicles} />
      ) : (
        <p className="text-muted">Tap “Save” on any car to keep it here, on this device.</p>
      )}
    </>
  );
}
