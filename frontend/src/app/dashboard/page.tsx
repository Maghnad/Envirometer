import type { Metadata } from "next";
import { DashboardClientPage } from "@/features/dashboard/DashboardClientPage";

export const metadata: Metadata = {
  title: "Daily Plan & Live Telemetry",
};

export default function DashboardPage(): React.JSX.Element {
  return <DashboardClientPage />;
}
