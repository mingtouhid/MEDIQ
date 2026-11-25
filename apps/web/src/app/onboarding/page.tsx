export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { Logo } from "@/components/ui/logo";
import { OnboardingForm } from "./form";

export const metadata = { title: "Set up your account" };

export default async function OnboardingPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/auth/sign-in");
  if (viewer.mode === "preview") redirect("/app");
  if (viewer.onboarded) redirect("/app");

  return (
    <div className="pt-safe pb-safe min-h-dvh px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Logo />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Set up your account</h1>
        <p className="mt-1.5 text-sm text-muted">We only ask for what helps tailor MEDIQ. Nothing here is about patients.</p>
        <div className="mt-8 rounded-2xl border border-border bg-surface p-5 sm:p-8">
          <OnboardingForm defaultName={viewer.displayName} />
        </div>
      </div>
    </div>
  );
}
