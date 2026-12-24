"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="py-20 text-center">
      <p className="mb-4 text-muted">We could not load this page.</p>
      <button onClick={reset} className="rounded-full bg-brand px-6 py-2 font-semibold text-page">
        Try again
      </button>
    </div>
  );
}
