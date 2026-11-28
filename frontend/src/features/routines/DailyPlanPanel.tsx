import React from "react";
import { ExternalAnchor } from "@/shared/components/MetricTile";
import type { DailyAirPlanResponse } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

interface DailyPlanPanelProps {
  readonly routine: DailyAirPlanResponse;
}

function buildGoogleCalendarUrl(
  city: string,
  currentNaqi: number,
  slot: DailyAirPlanResponse["slots"][number],
): string {
  const parts = slot.time_window.split("-").map((s) => s.trim().replace(":", ""));
  const today = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const startHm = parts[0] && parts[0].length === 4 ? `${parts[0]}00` : "140000";
  const endHm = parts[1] && parts[1].length === 4 ? `${parts[1]}00` : "160000";
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: `Envirometer: ${slot.activity} (${city})`,
    dates: `${today}T${startHm}/${today}T${endHm}`,
    details: `${slot.recommendation} Expected NAQI: ${slot.expected_naqi} (${slot.band}). Current city NAQI: ${currentNaqi}.`,
    location: city,
  });
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}

export function DailyPlanPanel({
  routine,
}: DailyPlanPanelProps): React.JSX.Element {
  const windowStyle = getBandStyle(routine.cleanest_window.band);

  return (
    <section
      aria-labelledby="daily-plan-heading"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="grid gap-4 border-b border-hairline pb-5 lg:grid-cols-[1.4fr_1fr] lg:items-center">
        <div>
          <h2
            id="daily-plan-heading"
            className="font-serif text-2xl font-semibold text-ink"
          >
            Your Hour-by-Hour Daily Plan
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Follow these timings today for airing out rooms, commuting, exercise,
            and kids&apos; outdoor play. {routine.narrative_summary}
          </p>
        </div>

        <div
          className={`rounded border border-hairline border-l-4 bg-canvas p-4 ${windowStyle.accentBorder}`}
        >
          <div className="text-xs font-medium text-muted">
            Cleanest Time to Open Windows Today
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xl font-semibold tabular-nums text-ink">
              {routine.cleanest_window.start_hour} –{" "}
              {routine.cleanest_window.end_hour}
            </span>
            <span
              className={`rounded border px-2 py-0.5 text-xs font-medium ${windowStyle.badge}`}
            >
              NAQI {routine.cleanest_window.avg_naqi} ({routine.cleanest_window.band})
            </span>
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-pine">
            Avoids {routine.cleanest_window.pm25_avoided_vs_peak_ugm3.toFixed(1)}{" "}
            µg/m³ vs peak smog hour
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {routine.slots.map((slot) => {
          const bandStyle = getBandStyle(slot.band);
          return (
            <article
              key={slot.slot_label}
              className={`flex flex-col justify-between rounded border border-hairline border-l-4 bg-canvas/70 p-4 ${bandStyle.accentBorder}`}
            >
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">
                    {slot.slot_label}
                  </h3>
                  <span className="font-mono text-xs font-medium text-ink">
                    {slot.time_window}
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  {slot.recommendation}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5 font-mono text-xs tabular-nums">
                <span className={`rounded border px-2 py-0.5 ${bandStyle.badge}`}>
                  NAQI {slot.expected_naqi}
                </span>
                <span className="rounded border border-hairline bg-white px-2 py-0.5 text-ink">
                  -{slot.pm25_avoided_ugm3.toFixed(1)} µg/m³
                </span>
                {slot.co2e_saved_kg > 0 && (
                  <span className="rounded border border-hairline bg-white px-2 py-0.5 text-pine">
                    -{slot.co2e_saved_kg.toFixed(2)} kg CO2e
                  </span>
                )}
                <ExternalAnchor
                  href={buildGoogleCalendarUrl(routine.city, routine.current_naqi, slot)}
                  className="ml-auto font-sans text-xs font-medium text-pine underline underline-offset-4 hover:text-ink"
                >
                  + Google Calendar
                </ExternalAnchor>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
