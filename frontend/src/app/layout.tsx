import type { Metadata } from "next";
import { IBM_Plex_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { AuthProvider } from "@/features/auth/AuthContext";
import { SkipLink } from "@/shared/components/SkipLink";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Envirometer — Urban Air Quality & Routine Planner",
    template: "%s | Envirometer",
  },
  description:
    "Real-time CPCB NAQI telemetry, Cleanest Window Finder, indoor PM2.5 simulation, emission swaps, and grounded household guidance.",
};

/**
 * Root layout applying deliberate typography and keyboard skip-link navigation.
 */
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${newsreader.variable} ${plexMono.variable}`}
    >
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        <SkipLink />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
