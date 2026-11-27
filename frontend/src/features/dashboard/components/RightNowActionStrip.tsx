import React from "react";
import type { NAQIBand, PurifierLevel, WindowState } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";
import type { WorkspaceTab } from "./WorkspaceTabsBar";

const SUMMARY_CARD_CLASS = "rounded border border-hairline bg-surface p-4";

export function RightNowActionStrip({
  outdoorNaqi,
  outdoorBand,
  cleanestWindow,
  indoorNaqi,
  windowState,
  purifierLevel,
  onJumpTab,
}: {
  readonly outdoorNaqi: number | undefined;
  readonly outdoorBand: NAQIBand | undefined;
  readonly cleanestWindow: string | undefined;
  readonly indoorNaqi: number | undefined;
  readonly windowState: WindowState;
  readonly purifierLevel: PurifierLevel;
  readonly onJumpTab: (tab: WorkspaceTab) => void;
}): React.JSX.Element {
  const bandStyle = outdoorBand ? getBandStyle(outdoorBand) : null;
  const outdoorAction =
    outdoorNaqi !== undefined && outdoorNaqi > 200
      ? "Limit outdoor exertion; keep kids inside."
      : "Brief outdoor walks are acceptable.";

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className={SUMMARY_CARD_CLASS}>
        <div className="text-xs font-medium text-muted">Right Now Outside</div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums text-ink">
            {outdoorNaqi ?? "—"}
          </span>
          {outdoorBand && bandStyle && (
            <span className={`rounded border px-2 py-0.5 text-xs font-medium ${bandStyle.badge}`}>
              {outdoorBand}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted">{outdoorAction}</p>
      </div>

      <div className={SUMMARY_CARD_CLASS}>
        <div className="text-xs font-medium text-muted">Best Time to Open Windows Today</div>
        <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
          {cleanestWindow ?? "—"}
        </div>
        <p className="mt-1.5 text-xs text-muted">
          Open opposite windows for 20–25 mins here, then close before evening smog rises.
        </p>
      </div>

      <div className={SUMMARY_CARD_CLASS}>
        <div className="text-xs font-medium text-muted">Projected Indoor Air</div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums text-pine">
            NAQI {indoorNaqi ?? "—"}
          </span>
          <button
            type="button"
            onClick={() => onJumpTab("room")}
            className="text-xs font-medium text-pine underline underline-offset-4 hover:text-ink"
          >
            Test room fixes →
          </button>
        </div>
        <p className="mt-1.5 text-xs text-muted">
          Estimate for {windowState} windows &amp; {purifierLevel} filtration.
        </p>
      </div>
    </div>
  );
}
