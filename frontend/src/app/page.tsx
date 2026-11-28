import type { Metadata } from "next";
import { HomeClientPage } from "@/features/home/HomeClientPage";

export const metadata: Metadata = {
  title: "Home — Urban Air Quality & Routine Planner",
};

export default function HomePage(): React.JSX.Element {
  return <HomeClientPage />;
}
