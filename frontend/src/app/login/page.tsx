import type { Metadata } from "next";
import { AuthFormCard } from "@/features/auth/AuthFormCard";
import { TopNav } from "@/shared/components/TopNav";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage(): React.JSX.Element {
  return (
    <div className="min-h-screen bg-canvas">
      <TopNav activeRoute="login" />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <AuthFormCard mode="login" />
      </main>
    </div>
  );
}
