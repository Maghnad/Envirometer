import React from "react";
import Link from "next/link";
import { SiteFooter } from "@/shared/components/SiteFooter";
import { TopNav } from "@/shared/components/TopNav";

export default function NotFound(): React.JSX.Element {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <TopNav activeRoute="home" />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-2xl flex-1 px-4 py-16 focus:outline-none">
        <div className="rounded border border-hairline bg-surface p-6">
          <h1 className="font-serif text-2xl font-semibold text-ink">Page not found</h1>
          <p className="mt-2 text-sm text-muted">
            The air-quality route you requested does not exist.
          </p>
          <Link href="/" className="btn-primary mt-5">
            Back to Envirometer home
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
