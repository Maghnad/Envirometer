"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import { HouseholdProfileForm } from "@/features/profile/HouseholdProfileForm";
import { TopNav } from "@/shared/components/TopNav";

export default function OnboardingPage(): React.JSX.Element {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/login");
    }
  }, [isLoading, user, router]);

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav activeRoute="onboarding" />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {isLoading || !user ? (
          <div>
            <h1 className="font-serif text-2xl font-semibold text-ink">
              Household Profile Setup
            </h1>
            <p className="mt-2 text-sm text-muted">Verifying household session...</p>
          </div>
        ) : (
          <HouseholdProfileForm />
        )}
      </main>
    </div>
  );
}
