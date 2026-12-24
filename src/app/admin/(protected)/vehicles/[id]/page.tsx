import Link from "next/link";
import { notFound } from "next/navigation";
import { StatusBadge } from "@/components/ui/status-badge";
import { changePhoto, changeVehicle } from "@/features/inventory/actions";
import { PhotoUploader } from "@/features/inventory/photo-uploader";
import { formOptions, getVehicle } from "@/features/inventory/queries";
import { VehicleForm } from "@/features/inventory/vehicle-form";
import { requirePermission } from "@/lib/auth/require-staff";

const button = "rounded-full border border-muted/40 px-4 py-1 text-sm hover:border-brand";

export default async function VehiclePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const staff = await requirePermission("inventory.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [found, options, note] = await Promise.all([getVehicle(id), formOptions(), searchParams]);
  if (!found) notFound();
  const { vehicle, values, featureIds, images } = found;
  const model = options.models.find((m) => m.id === vehicle.model_id);
  const brand = options.brands.find((b) => b.id === model?.parent);

  const actions = [
    vehicle.publication_status === "published"
      ? ["unpublish", "Unpublish"]
      : ["publish", "Publish"],
    vehicle.is_featured ? ["unfeature", "Remove from featured"] : ["feature", "Feature"],
    ["available", "Mark available"],

    ["pending_sale", "Pending sale"],

    ["archived", "Archive"],
    ["duplicate", "Duplicate"],
  ].filter(([action]) => action !== vehicle.status);

  return (
    <>
      <h1 className="text-2xl font-bold">
        {values.year} {brand?.name} {model?.name}
      </h1>
      <p className="my-2 flex items-center gap-2 text-muted">
        {vehicle.reference} <StatusBadge value={vehicle.status} />
        <StatusBadge value={vehicle.publication_status} />
      </p>
      {note.error && (
        <p role="alert" className="text-red-700">
          {note.error}
        </p>
      )}
      {note.saved && (
        <p role="status" className="text-emerald-700">
          Saved.
        </p>
      )}
      <form action={changeVehicle.bind(null, vehicle.id)} className="my-4 flex flex-wrap gap-2">
        {actions.map(([action, label]) => (
          <button key={action} name="action" value={action} className={button}>
            {label}
          </button>
        ))}
      </form>

      {staff.permissions.includes("sales.manage") &&
        !["sold", "archived"].includes(vehicle.status) && (
          <p className="mb-4 flex gap-4 text-sm">
            {vehicle.status === "available" && (
              <Link
                className="text-brand underline"
                href={`/admin/reservations/new?vehicle=${vehicle.id}`}
              >
                Reserve for a customer
              </Link>
            )}
            <Link className="text-brand underline" href="/admin/sales/new">
              Record a sale
            </Link>
          </p>
        )}

      <section className="mb-8">
        <h2 className="mb-2 font-semibold text-brand">Photos</h2>
        <PhotoUploader vehicleId={vehicle.id} />
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image) => (
            <form
              key={image.id}
              action={changePhoto.bind(null, vehicle.id, image.id)}
              className="space-y-2 rounded-xl border border-body/10 p-2"
            >
              {/* Signed links expire, so the image optimiser is not used here. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt={image.caption}
                className="aspect-[4/3] w-full rounded-lg object-cover"
              />
              <input
                name="caption"
                defaultValue={image.caption}
                placeholder="Caption"
                className="w-full rounded bg-panel px-2 py-1 text-sm"
              />
              <input
                name="category"
                defaultValue={image.category}
                placeholder="Gallery (e.g. Interior)"
                className="w-full rounded bg-panel px-2 py-1 text-sm"
              />
              <div className="flex flex-wrap gap-1">
                {image.isPrimary ? (
                  <span className="px-2 py-1 text-sm text-brand">Main photo</span>
                ) : (
                  <button name="action" value="primary" className={button}>
                    Make main
                  </button>
                )}
                <button name="action" value="earlier" className={button} aria-label="Move earlier">
                  ←
                </button>
                <button name="action" value="later" className={button} aria-label="Move later">
                  →
                </button>
                <button name="action" value="details" className={button}>
                  Save text
                </button>
                <button name="action" value="remove" className={button}>
                  Remove
                </button>
              </div>
            </form>
          ))}
        </div>
      </section>

      <VehicleForm
        key={vehicle.id}
        vehicleId={vehicle.id}
        values={values}
        featureIds={featureIds}
        options={options}
      />
    </>
  );
}
