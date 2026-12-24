export function Notice({ saved, error }: { saved?: string; error?: string }) {
  if (error) {
    return (
      <p role="alert" className="mb-3 text-red-700">
        {error}
      </p>
    );
  }
  return saved ? (
    <p role="status" className="mb-3 text-emerald-700">
      Saved.
    </p>
  ) : null;
}
