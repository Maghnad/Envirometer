"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiClientError } from "@/shared/api";
import { TextInputField } from "@/shared/components/FormFields";
import { useAuth } from "./AuthContext";

interface AuthFormCardProps {
  readonly mode: "login" | "signup";
}

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 300;
const HTTP_TOO_MANY_REQUESTS = 429;

function formatCooldown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = String(seconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function useAuthFormState(isSignup: boolean) {
  const router = useRouter();
  const { login, signup, loginDemo } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  function handleFailure(err: unknown): void {
    const isRateLimited =
      err instanceof ApiClientError && err.status === HTTP_TOO_MANY_REQUESTS;
    if (!isSignup) {
      const nextCount = failedAttempts + 1;
      setFailedAttempts(nextCount);
      if (isRateLimited || nextCount >= MAX_LOGIN_ATTEMPTS) {
        setCooldownSeconds(LOCKOUT_SECONDS);
      }
    }
    setError(
      err instanceof ApiClientError
        ? err.message
        : "Unable to complete authentication.",
    );
  }

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!isSignup && cooldownSeconds > 0) return;
    setError(null);
    setSubmitting(true);
    try {
      if (isSignup) {
        await signup(email, password, fullName);
        router.push("/onboarding");
      } else {
        await login(email, password);
        setFailedAttempts(0);
        setCooldownSeconds(0);
        router.push("/dashboard");
      }
    } catch (err) {
      handleFailure(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoClick(): Promise<void> {
    setError(null);
    setSubmitting(true);
    try {
      await loginDemo();
      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Demo household session failed.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return {
    fullName,
    setFullName,
    email,
    setEmail,
    password,
    setPassword,
    error,
    submitting,
    failedAttempts,
    cooldownSeconds,
    handleSubmit,
    handleDemoClick,
  };
}

export function AuthFormCard({ mode }: AuthFormCardProps): React.JSX.Element {
  const isSignup = mode === "signup";
  const {
    fullName,
    setFullName,
    email,
    setEmail,
    password,
    setPassword,
    error,
    submitting,
    failedAttempts,
    cooldownSeconds,
    handleSubmit,
    handleDemoClick,
  } = useAuthFormState(isSignup);

  const isLocked = !isSignup && cooldownSeconds > 0;
  const remainingAttempts = Math.max(0, MAX_LOGIN_ATTEMPTS - failedAttempts);
  const idleLabel = isSignup ? "Continue to onboarding" : "Sign in";
  const actionLabel = isLocked
    ? `Locked (${formatCooldown(cooldownSeconds)})`
    : idleLabel;
  const submitLabel = submitting ? "Working..." : actionLabel;

  return (
    <section className="mx-auto max-w-md border border-hairline bg-surface p-6 sm:p-8">
      <h1 className="font-serif text-2xl font-semibold text-ink">
        {isSignup ? "Create household account" : "Sign in to Envirometer"}
      </h1>
      <p className="mt-1.5 text-sm text-muted">
        {isSignup
          ? "Set up your location, family sensitivity, and daily fuel profile."
          : "Protected login (max 5 failed attempts per 5 minutes)."}
      </p>

      {error && (
        <div
          id="auth-error-banner"
          role="alert"
          aria-live="polite"
          className="mt-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"
        >
          {error}
        </div>
      )}

      {!isSignup && failedAttempts > 0 && !isLocked && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-1.5 font-mono text-xs text-amber-950"
        >
          Security notice: {remainingAttempts} sign-in attempt(s) remaining before temporary cooldown.
        </div>
      )}

      <form
        aria-busy={submitting}
        onSubmit={(e) => {
          handleSubmit(e).catch(() => undefined);
        }}
        className="mt-6 space-y-4"
      >
        {isSignup && (
          <TextInputField
            id="auth-full-name"
            label="Household or full name"
            required
            minLength={2}
            value={fullName}
            onChange={setFullName}
            placeholder="Sharma Residence"
          />
        )}

        <TextInputField
          id="auth-email"
          label="Email address"
          type="email"
          required
          autoComplete="email"
          invalid={Boolean(error)}
          describedBy={error ? "auth-error-banner" : undefined}
          value={email}
          onChange={setEmail}
          placeholder="name@example.com"
        />

        <TextInputField
          id="auth-password"
          label="Password"
          type="password"
          required
          minLength={8}
          autoComplete={isSignup ? "new-password" : "current-password"}
          invalid={Boolean(error)}
          describedBy={error ? "auth-error-banner" : undefined}
          value={password}
          onChange={setPassword}
        />

        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
          <button
            type="submit"
            disabled={submitting || isLocked}
            className="btn-primary flex-1"
          >
            {submitLabel}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              handleDemoClick().catch(() => undefined);
            }}
            className="btn-secondary flex-1"
          >
            1-Click Demo Household
          </button>
        </div>
      </form>

      <p className="mt-5 border-t border-hairline pt-4 text-sm text-muted">
        {isSignup ? "Already have an account? " : "New to Envirometer? "}
        <Link
          href={isSignup ? "/login" : "/signup"}
          className="font-medium text-pine underline underline-offset-4"
        >
          {isSignup ? "Sign in" : "Create household account"}
        </Link>
      </p>
    </section>
  );
}
