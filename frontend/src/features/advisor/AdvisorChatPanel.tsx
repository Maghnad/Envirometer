"use client";

import React, { useState } from "react";
import { apiRequest } from "@/shared/api";
import type { AdvisorChatResponse } from "@/shared/contracts";

const SAMPLE_QUESTIONS = [
  "Is it safe for my toddler outside today?",
  "When should I air out the house?",
  "How much CO2e does switching to Metro save?",
];

interface ChatTurn {
  readonly id: number;
  readonly prompt: string;
  readonly response: AdvisorChatResponse;
}

export function AdvisorChatPanel(): React.JSX.Element {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function askAdvisor(promptText: string): Promise<void> {
    const trimmed = promptText.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<AdvisorChatResponse>("/advisor/chat", {
        method: "POST",
        body: JSON.stringify({ message: trimmed }),
      });
      setHistory((prev) => [
        ...prev,
        { id: Date.now(), prompt: trimmed, response: data },
      ]);
      setQuestion("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Advisor request failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      aria-labelledby="advisor-heading"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-3">
        <div>
          <h2 id="advisor-heading" className="font-serif text-2xl font-semibold text-ink">
            Ask the Household Air Advisor
          </h2>
          <p className="mt-1 text-sm text-muted">
            Use anytime for quick answers on child outdoor safety, window timings, masks, or
            purifiers—all responses use your home&apos;s live air numbers.
          </p>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            aria-label="Clear conversation history"
            onClick={() => setHistory([])}
            className="min-h-[36px] rounded border border-hairline px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            Clear thread
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {SAMPLE_QUESTIONS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              askAdvisor(sample).catch(() => undefined);
            }}
            className="btn-secondary !px-3 !py-1.5 !text-xs"
          >
            {sample}
          </button>
        ))}
      </div>

      {history.length > 0 && (
        <div aria-live="polite" className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
          {history.map((turn) => (
            <div
              key={turn.id}
              className="space-y-2 rounded border border-hairline bg-canvas p-4"
            >
              <div className="border-l-2 border-pine pl-3 text-sm font-medium text-ink">
                {turn.prompt}
              </div>
              <p className="text-sm leading-relaxed text-ink">{turn.response.reply}</p>
              <div className="flex flex-wrap gap-3 border-t border-hairline pt-2 font-mono text-xs text-muted">
                <span>{turn.response.telemetry.city}</span>
                <span>Outdoor NAQI {turn.response.telemetry.outdoor_naqi}</span>
                <span>Indoor NAQI {turn.response.telemetry.projected_indoor_naqi}</span>
                <span>Window {turn.response.telemetry.cleanest_window}</span>
              </div>
              <p className="text-xs text-muted">{turn.response.disclaimer}</p>
            </div>
          ))}
        </div>
      )}

      <form
        aria-busy={loading}
        onSubmit={(e) => {
          e.preventDefault();
          askAdvisor(question).catch(() => undefined);
        }}
        className="mt-4 flex gap-2"
      >
        <label htmlFor="advisor-input" className="sr-only">
          Ask the AI Air Advisor
        </label>
        <input
          id="advisor-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about toddler outdoor safety, airing windows, or purifiers..."
          className="flex-1 rounded border border-hairline bg-white px-3 py-2 text-sm text-ink"
        />
        <button type="submit" disabled={loading} className="btn-primary !px-5">
          {loading ? "Checking..." : "Ask"}
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-3 text-sm text-red-800">
          {error}
        </div>
      )}
    </section>
  );
}
