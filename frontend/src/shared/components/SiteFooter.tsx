import React from "react";

export function SiteFooter(): React.JSX.Element {
  return (
    <footer className="mt-10 border-t border-hairline bg-surface/70 px-4 py-4 text-center text-xs text-muted">
      <p>
        Envirometer — Live Open-Meteo &amp; CPCB NAQI household air guidance.
        Informational telemetry only; not medical diagnosis.
      </p>
    </footer>
  );
}
