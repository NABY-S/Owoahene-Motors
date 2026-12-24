/** Single-series horizontal bars: one hue, values written beside each bar. */
export function BarList({
  title,
  items,
  format = (n: number) => n.toLocaleString("en-GH"),
}: {
  title: string;
  items: { label: string; value: number }[];
  format?: (n: number) => string;
}) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <figure className="rounded-xl border border-body/10 bg-panel p-4">
      <figcaption className="mb-3 font-semibold">{title}</figcaption>
      {!items.length ? (
        <p className="text-sm text-muted">No data for these dates.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {items.map((i) => (
            <li key={i.label} title={`${i.label}: ${format(i.value)}`} className="group">
              <div className="flex justify-between gap-3">
                <span className="text-muted capitalize">{i.label.replaceAll("_", " ")}</span>
                <span>{format(i.value)}</span>
              </div>
              <div className="mt-1 h-2">
                <div
                  className="h-2 rounded-r bg-brand group-hover:brightness-125"
                  style={{ width: `${(i.value / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

/** Adds up rows that share a label. */
export function totals(rows: Record<string, unknown>[], label: string, value: string) {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const key = String(row[label]);
    sums.set(key, (sums.get(key) ?? 0) + Number(row[value] ?? 0));
  }
  return [...sums].map(([name, total]) => ({ label: name, value: total }));
}
