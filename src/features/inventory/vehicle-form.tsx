"use client";

import { useActionState } from "react";
import { saveVehicle, type VehicleState } from "./actions";
import type { FormOptions, Option } from "./queries";
import { SECTIONS, type Field } from "./schema";

const box = "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body";

function choices(options: Option[], current: string) {
  return options
    .filter((o) => o.is_active || o.id === current)
    .map((o) => (
      <option key={o.id} value={o.id}>
        {o.name}
      </option>
    ));
}

function Control({ field, value, options }: { field: Field; value: string; options: FormOptions }) {
  const common = {
    name: field.name,
    defaultValue: value,
    required: field.required,
    className: box,
  };
  if (field.type === "textarea") return <textarea {...common} rows={3} />;
  if (field.type === "model") {
    return (
      <select {...common}>
        <option value="">Choose…</option>
        {options.brands.map((brand) => (
          <optgroup key={brand.id} label={brand.name}>
            {choices(
              options.models.filter((m) => m.parent === brand.id),
              value,
            )}
          </optgroup>
        ))}
      </select>
    );
  }
  if (field.type === "lookup" || field.type === "select") {
    return (
      <select {...common}>
        {!field.required && <option value="">Not set</option>}
        {field.options
          ? field.options.map((o) => <option key={o}>{o}</option>)
          : choices(options.lookups[field.name] ?? [], value)}
      </select>
    );
  }
  return <input {...common} inputMode={field.type === "number" ? "decimal" : undefined} />;
}

export function VehicleForm({
  vehicleId,
  values,
  featureIds,
  options,
}: {
  vehicleId: string | null;
  values: Record<string, string>;
  featureIds: string[];
  options: FormOptions;
}) {
  const [state, action, pending] = useActionState<VehicleState, FormData>(
    saveVehicle.bind(null, vehicleId),
    {},
  );
  const current = state.values ?? values;
  const selected = state.features ?? featureIds;
  return (
    // Remount after a failed save so typed values are restored.
    <form key={state.attempt ?? 0} action={action} className="space-y-6">
      {SECTIONS.map((section) => (
        <fieldset key={section.title} className="rounded-xl border border-body/10 p-4">
          <legend className="px-2 font-semibold text-brand">{section.title}</legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {section.fields.map((field) =>
              field.type === "checkbox" ? (
                <label key={field.name} className="flex items-center gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    name={field.name}
                    defaultChecked={current[field.name] === "on"}
                  />
                  {field.label}
                </label>
              ) : (
                <label
                  key={field.name}
                  className={`text-sm text-muted ${field.type === "textarea" ? "sm:col-span-2 lg:col-span-3" : ""}`}
                >
                  {field.label}
                  {field.required && " *"}
                  <Control field={field} value={current[field.name] ?? ""} options={options} />
                </label>
              ),
            )}
          </div>
        </fieldset>
      ))}
      <fieldset className="rounded-xl border border-body/10 p-4">
        <legend className="px-2 font-semibold text-brand">Features</legend>
        <div className="grid gap-4 sm:grid-cols-4">
          {options.featureGroups.map((group) => (
            <div key={group.id}>
              <p className="mb-1 text-sm font-semibold">{group.name}</p>
              {options.features
                .filter((f) => f.parent === group.id && (f.is_active || selected.includes(f.id)))
                .map((f) => (
                  <label key={f.id} className="flex items-center gap-2 text-sm text-muted">
                    <input
                      type="checkbox"
                      name="features"
                      value={f.id}
                      defaultChecked={selected.includes(f.id)}
                    />
                    {f.name}
                  </label>
                ))}
            </div>
          ))}
        </div>
      </fieldset>
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="rounded-full bg-brand px-8 py-3 font-semibold text-page disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save vehicle"}
      </button>
    </form>
  );
}
