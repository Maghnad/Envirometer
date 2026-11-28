import React from "react";

export type WorkspaceTab = "today" | "room" | "swaps" | "advisor" | "all";

const WORKSPACE_TABS: readonly {
  readonly id: WorkspaceTab;
  readonly label: string;
  readonly guide: string;
}[] = [
  {
    id: "today",
    label: "1. Today's Air & Schedule",
    guide: "Check this every morning: see live outdoor air quality and the exact hours to open windows, commute, or exercise.",
  },
  {
    id: "room",
    label: "2. Clean Your Room",
    guide: "Use this when outdoor air is poor: test closing windows, purifier speed, cooking exhaust, and low-cost home hacks.",
  },
  {
    id: "swaps",
    label: "3. Commute & Stove Swaps",
    guide: "Use this for longer-term changes: compare metro vs car and induction vs LPG savings in smoke, carbon, and rupees.",
  },
  {
    id: "advisor",
    label: "4. Ask Air Advisor",
    guide: "Ask everyday questions like whether it is safe for kids outside right now, backed by your live numbers.",
  },
  {
    id: "all",
    label: "Show Everything",
    guide: "Full view showing all tools together on one page.",
  },
];

export function WorkspaceTabsBar({
  activeTab,
  onSelectTab,
}: {
  readonly activeTab: WorkspaceTab;
  readonly onSelectTab: (tab: WorkspaceTab) => void;
}): React.JSX.Element {
  const currentTabMeta =
    WORKSPACE_TABS.find((t) => t.id === activeTab) ?? WORKSPACE_TABS[0];

  return (
    <div className="space-y-2 border-b border-hairline pb-3">
      <div role="group" aria-label="Choose what you want to do" className="flex flex-wrap gap-1.5">
        {WORKSPACE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeTab === tab.id}
            aria-controls="workspace-panels"
            onClick={() => onSelectTab(tab.id)}
            className={`btn-tab min-h-[36px] ${
              activeTab === tab.id
                ? "border-ink bg-ink text-white shadow-sm"
                : "border-hairline bg-surface text-ink hover:border-zinc-400 hover:bg-well/60"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {currentTabMeta && (
        <p aria-live="polite" className="text-xs text-muted">
          {currentTabMeta.guide}
        </p>
      )}
    </div>
  );
}
