"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/features/auth/AuthContext";

interface TopNavProps {
  readonly activeRoute: "home" | "dashboard" | "onboarding" | "login" | "signup";
}

function navLinkClass(isActive: boolean): string {
  const base = "rounded-md px-3 py-1.5 text-sm font-medium transition-all duration-150";
  if (isActive) {
    return `${base} bg-ink text-white shadow-sm`;
  }
  return `${base} text-muted hover:bg-well hover:text-ink`;
}

export function TopNav({ activeRoute }: TopNavProps): React.JSX.Element {
  const { user, logout } = useAuth();

  return (
    <header className="border-b border-hairline bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-baseline gap-3">
          <Link
            href="/"
            className="font-serif text-xl font-semibold tracking-tight text-ink"
          >
            Envirometer
          </Link>
          <span className="hidden text-xs text-muted sm:inline">
            Daily Air Quality Guide for Families
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                href="/dashboard"
                aria-current={activeRoute === "dashboard" ? "page" : undefined}
                className={navLinkClass(activeRoute === "dashboard")}
              >
                Daily Plan & Tools
              </Link>
              <Link
                href="/onboarding"
                aria-current={activeRoute === "onboarding" ? "page" : undefined}
                className={navLinkClass(activeRoute === "onboarding")}
              >
                Home Settings
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout().catch(() => undefined);
                }}
                className="btn-secondary !px-3 !py-1.5"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                aria-current={activeRoute === "login" ? "page" : undefined}
                className={navLinkClass(activeRoute === "login")}
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                aria-current={activeRoute === "signup" ? "page" : undefined}
                className="btn-primary !px-3.5 !py-1.5"
              >
                Set up my home
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
