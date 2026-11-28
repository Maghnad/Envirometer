import React from "react";

interface MetricTileProps {
  readonly label: string;
  readonly value: React.ReactNode;
  readonly valueToneClass?: string;
  readonly valueSizeClass?: string;
  readonly subtext?: React.ReactNode;
}

export function MetricTile({
  label,
  value,
  valueToneClass = "text-ink",
  valueSizeClass = "text-lg",
  subtext,
}: MetricTileProps): React.JSX.Element {
  return (
    <div className="rounded border border-hairline bg-canvas p-3">
      <div className="text-xs text-muted">{label}</div>
      <div
        className={`mt-0.5 font-mono font-medium tabular-nums ${valueSizeClass} ${valueToneClass}`}
      >
        {value}
      </div>
      {subtext && <div className="mt-0.5 font-mono text-[11px] text-muted">{subtext}</div>}
    </div>
  );
}

interface ExternalAnchorProps {
  readonly href: string;
  readonly className?: string;
  readonly children: React.ReactNode;
}

export function ExternalAnchor({
  href,
  className = "text-xs font-medium text-pine underline underline-offset-4 hover:text-ink",
  children,
}: ExternalAnchorProps): React.JSX.Element {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span className="sr-only"> (opens in new tab)</span>
    </a>
  );
}
