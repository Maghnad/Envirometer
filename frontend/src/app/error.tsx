"use client";

import React from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}): React.JSX.Element {
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl px-4 py-16 focus:outline-none">
      <div role="alert" className="rounded border border-hairline bg-surface p-6">
        <h1 className="font-serif text-2xl font-semibold text-ink">
          Unable to load air telemetry view
        </h1>
        <p className="mt-2 text-sm text-muted">
          {error.message || "An unexpected client error occurred."}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className="btn-primary">
            Try again
          </button>
          <Link href="/" className="btn-secondary">
            Return home
          </Link>
        </div>
      </div>
    </main>
  );
}
