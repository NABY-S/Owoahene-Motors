const COLOURS: Record<string, string> = {
  available: "bg-emerald-500/20 text-emerald-700",
  published: "bg-emerald-500/20 text-emerald-700",
  reserved: "bg-amber-500/20 text-amber-700",
  pending_sale: "bg-sky-500/20 text-sky-700",
  sold: "bg-rose-500/20 text-rose-700",
  paid: "bg-emerald-500/20 text-emerald-700",
  partially_paid: "bg-amber-500/20 text-amber-700",
  deposit_received: "bg-emerald-500/20 text-emerald-700",
};

export function StatusBadge({ value }: { value: string }) {
  return (
    <span
      className={`rounded-full px-2 py-1 text-xs whitespace-nowrap capitalize ${COLOURS[value] ?? "bg-body/10 text-muted"}`}
    >
      {value.replace("_", " ")}
    </span>
  );
}
