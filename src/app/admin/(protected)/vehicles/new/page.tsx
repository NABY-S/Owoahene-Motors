import { formOptions } from "@/features/inventory/queries";
import { VehicleForm } from "@/features/inventory/vehicle-form";
import { requirePermission } from "@/lib/auth/require-staff";

export default async function NewVehiclePage() {
  await requirePermission("inventory.manage");
  return (
    <>
      <h1 className="mb-1 text-2xl font-bold">Add vehicle</h1>
      <p className="mb-4 text-muted">Save first, then add photos and publish.</p>
      <VehicleForm
        vehicleId={null}
        values={{ currency: "GHS" }}
        featureIds={[]}
        options={await formOptions()}
      />
    </>
  );
}
