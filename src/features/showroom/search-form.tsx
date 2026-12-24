import type { Filters } from "./filters";
import { SORTS } from "./filters";
import type { Choice } from "./queries";

const box = "mt-1 w-full rounded-lg border border-body/15 bg-panel px-3 py-2 text-body";
type Choices = Awaited<ReturnType<typeof import("./queries").choices>>;

function Pick({
  name,
  label,
  items,
  value,
}: {
  name: string;
  label: string;
  items: Choice[];
  value?: string;
}) {
  return (
    <label className="text-sm text-muted">
      {label}
      <select name={name} defaultValue={value ?? ""} className={box}>
        <option value="">Any</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Num({ name, label, value }: { name: string; label: string; value?: number }) {
  return (
    <label className="text-sm text-muted">
      {label}
      <input name={name} inputMode="numeric" defaultValue={value} className={box} />
    </label>
  );
}

/** A plain GET form: every search has its own shareable address and works without scripts. */
export function SearchForm({
  choices,
  filters,
  compact,
}: {
  choices: Choices;
  filters?: Filters;
  compact?: boolean;
}) {
  const ids = filters?.ids ?? {};
  const ranges = filters?.ranges ?? {};
  const models = choices.model.map((m) => ({
    id: m.id,
    name: `${choices.make.find((b) => b.id === m.brand_id)?.name ?? ""} ${m.name}`,
  }));
  models.sort((a, b) => a.name.localeCompare(b.name));
  const more = (
    <>
      <Pick name="fuel" label="Fuel" items={choices.fuel} value={ids.fuel} />
      <Pick
        name="transmission"
        label="Transmission"
        items={choices.transmission}
        value={ids.transmission}
      />
      <Pick
        name="drivetrain"
        label="Drivetrain"
        items={choices.drivetrain}
        value={ids.drivetrain}
      />
      <Pick name="condition" label="Condition" items={choices.condition} value={ids.condition} />
      <Num name="year_from" label="Year from" value={ranges.year_from} />
      <Num name="year_to" label="Year to" value={ranges.year_to} />
      <Num name="price_min" label="Min price (GH₵)" value={ranges.price_min} />
      <Num name="mileage_max" label="Max mileage (km)" value={ranges.mileage_max} />
      <Num name="engine_min" label="Engine from (cc)" value={ranges.engine_min} />
      <Num name="engine_max" label="Engine to (cc)" value={ranges.engine_max} />
    </>
  );
  return (
    <form action="/vehicles" className="space-y-3 rounded-2xl border border-body/10 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Pick name="make" label="Make" items={choices.make} value={ids.make} />
        <Pick name="model" label="Model" items={models} value={ids.model} />
        <Pick name="body" label="Body type" items={choices.body} value={ids.body} />
        <Num name="price_max" label="Max price (GH₵)" value={ranges.price_max} />
      </div>
      {!compact && (
        <>
          <details open={Object.keys({ ...ids, ...ranges }).length > 0}>
            <summary className="cursor-pointer text-brand">More filters</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{more}</div>
          </details>
          <label className="block max-w-xs text-sm text-muted">
            Sort by
            <select name="sort" defaultValue={filters?.sort} className={box}>
              {Object.entries(SORTS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <button className="rounded-full bg-brand px-8 py-2 font-semibold text-page">
        Search cars
      </button>
    </form>
  );
}
