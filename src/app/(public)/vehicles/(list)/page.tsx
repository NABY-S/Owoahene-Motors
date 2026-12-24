import type { Metadata } from "next";
import Link from "next/link";
import { parseFilters, toQuery, type Params } from "@/features/showroom/filters";
import { PAGE_SIZE, choices, searchVehicles } from "@/features/showroom/queries";
import { SearchForm } from "@/features/showroom/search-form";
import { VehicleGrid } from "@/features/showroom/vehicle-card";

export const metadata: Metadata = { title: "Cars for sale" };
export const dynamic = "force-dynamic";

export default async function VehiclesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const filters = parseFilters(await searchParams);
  const [{ vehicles, total }, options] = await Promise.all([searchVehicles(filters), choices()]);
  return (
    <>
      <h1 className="mb-4 text-3xl font-bold">Cars for sale</h1>
      <SearchForm choices={options} filters={filters} />
      <p className="my-4 text-muted">
        {total} {total === 1 ? "car" : "cars"} found ·{" "}
        <Link href="/vehicles" className="underline">
          Clear filters
        </Link>
      </p>
      {vehicles.length ? (
        <VehicleGrid vehicles={vehicles} />
      ) : (
        <p className="rounded-2xl bg-panel p-8 text-center text-muted">
          No cars match yet. Try fewer filters, or contact us about the car you want.
        </p>
      )}
      <div className="mt-6 flex justify-center gap-6">
        {filters.page > 1 && <Link href={toQuery(filters, filters.page - 1)}>← Previous</Link>}
        {filters.page * PAGE_SIZE < total && (
          <Link href={toQuery(filters, filters.page + 1)}>Next →</Link>
        )}
      </div>
    </>
  );
}
