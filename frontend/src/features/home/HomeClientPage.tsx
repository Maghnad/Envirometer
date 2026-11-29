"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import { CityPreviewInstrument } from "@/features/aqi/CityPreviewInstrument";
import { ApiClientError } from "@/shared/api";
import { SiteFooter } from "@/shared/components/SiteFooter";
import { TopNav } from "@/shared/components/TopNav";

function ArrowRightIcon(): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
    >
      <path
        d="M3.5 8h9m0 0L9 4.5M12.5 8 9 11.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HowItWorksSteps(): React.JSX.Element {
  return (
    <ol className="mt-10 grid grid-cols-1 gap-4 border-t border-hairline pt-6 sm:grid-cols-3">
      <li>
        <div className="font-mono text-xs font-medium text-pine">Step 1 • Setup</div>
        <div className="mt-1 text-sm font-semibold text-ink">Describe your home</div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Choose any city, kids or elders at home, commute mode, and cooking fuel.
        </p>
      </li>
      <li>
        <div className="font-mono text-xs font-medium text-pine">Step 2 • Morning</div>
        <div className="mt-1 text-sm font-semibold text-ink">Check live timings</div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          See exact hours to air out rooms, commute, walk, or keep kids indoors.
        </p>
      </li>
      <li>
        <div className="font-mono text-xs font-medium text-pine">Step 3 • Improve</div>
        <div className="mt-1 text-sm font-semibold text-ink">Test room &amp; travel fixes</div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Simulate purifiers, zero-cost hacks, and metro/induction savings before buying.
        </p>
      </li>
    </ol>
  );
}

export function HomeClientPage(): React.JSX.Element {
  const router = useRouter();
  const { user, loginDemo } = useAuth();
  const [startingDemo, setStartingDemo] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  async function handleDemoLaunch(): Promise<void> {
    setStartingDemo(true);
    setDemoError(null);
    try {
      await loginDemo();
      router.push("/dashboard");
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not start Demo Household. Ensure backend is running on port 8000.";
      setDemoError(msg);
    } finally {
      setStartingDemo(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <TopNav activeRoute="home" />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 focus:outline-none sm:px-6 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-start">
          <div>
            <h1 className="font-serif text-4xl font-semibold leading-[1.12] tracking-tight text-ink sm:text-5xl">
              Know when to open windows, when to stay inside, and what actually cleans your air.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
              Built for families dealing with winter smog. Enter any city,
              family members, commute, and stove once to get live daily schedules,
              room-level air fixes, and travel swap savings.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {user ? (
                <Link href="/dashboard" className="group btn-primary">
                  <span>Open my daily air plan</span>
                  <ArrowRightIcon />
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={startingDemo}
                    onClick={() => {
                      handleDemoLaunch();
                    }}
                    className="group btn-primary"
                  >
                    <span>
                      {startingDemo
                        ? "Loading demo household..."
                        : "Try Demo Household (Delhi NCR)"}
                    </span>
                    <ArrowRightIcon />
                  </button>
                  <Link href="/signup" className="btn-secondary">
                    Set up your own home
                  </Link>
                  <Link href="/login" className="btn-ghost">
                    Sign in
                  </Link>
                </>
              )}
            </div>

            {demoError && (
              <div
                role="alert"
                aria-live="polite"
                className="mt-4 max-w-xl rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"
              >
                {demoError}
              </div>
            )}

            <HowItWorksSteps />
          </div>

          <CityPreviewInstrument />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
