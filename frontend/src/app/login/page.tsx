import type { Metadata } from "next";
import { AuthFormCard } from "@/features/auth/AuthFormCard";
import { SiteFooter } from "@/shared/components/SiteFooter";
import { TopNav } from "@/shared/components/TopNav";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage(): React.JSX.Element {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <TopNav activeRoute="login" />
      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <AuthFormCard mode="login" />
      </main>
      <SiteFooter />
    </div>
  );
}
