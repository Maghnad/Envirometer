import type { Metadata } from "next";
import { AuthFormCard } from "@/features/auth/AuthFormCard";
import { TopNav } from "@/shared/components/TopNav";

export const metadata: Metadata = {
  title: "Create account",
};

export default function SignupPage(): React.JSX.Element {
  return (
    <div className="min-h-screen bg-canvas">
      <TopNav activeRoute="signup" />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <AuthFormCard mode="signup" />
      </main>
    </div>
  );
}
