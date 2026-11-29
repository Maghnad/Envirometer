import React, { useRef } from "react";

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
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const currentTabMeta =
    WORKSPACE_TABS.find((t) => t.id === activeTab) ?? WORKSPACE_TABS[0];

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, idx: number): void {
    const keyMap: Record<string, number> = {
      ArrowRight: (idx + 1) % WORKSPACE_TABS.length,
      ArrowLeft: (idx - 1 + WORKSPACE_TABS.length) % WORKSPACE_TABS.length,
      Home: 0,
      End: WORKSPACE_TABS.length - 1,
    };
    const nextIdx = keyMap[e.key];
    const targetTab = nextIdx !== undefined ? WORKSPACE_TABS[nextIdx] : undefined;
    if (nextIdx !== undefined && targetTab) {
      e.preventDefault();
      onSelectTab(targetTab.id);
      tabRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div className="space-y-2 border-b border-hairline pb-3">
      <div
        role="tablist"
        aria-label="Choose what you want to do"
        className="flex flex-wrap gap-1.5"
      >
        {WORKSPACE_TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`workspace-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="workspace-panels"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelectTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`btn-tab min-h-[36px] ${
                isSelected
                  ? "border-ink bg-ink text-white shadow-sm"
                  : "border-hairline bg-surface text-ink hover:border-zinc-400 hover:bg-well/60"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {currentTabMeta && (
        <p aria-live="polite" className="text-xs text-muted">
          {currentTabMeta.guide}
        </p>
      )}
    </div>
  );
}
