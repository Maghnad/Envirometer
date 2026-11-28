import type { Metadata } from "next";
import { OnboardingClientPage } from "@/features/profile/OnboardingClientPage";

export const metadata: Metadata = {
  title: "Household Profile Setup",
};

export default function OnboardingPage(): React.JSX.Element {
  return <OnboardingClientPage />;
}
