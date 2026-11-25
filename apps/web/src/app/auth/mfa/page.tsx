import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/ui/auth-card";
import { getViewer } from "@/lib/auth";
import { MfaChallenge } from "./form";

export const metadata = { title: "Enter your code" };
export const dynamic = "force-dynamic";

export default async function MfaPage({ searchParams }: PageProps<"/auth/mfa">) {
  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in") redirect("/auth/sign-in");
  const { next } = await searchParams;
  const safe = typeof next === "string" && (next.startsWith("/app") || next.startsWith("/admin")) ? next : "/app";
  if (viewer.aal === "aal2") redirect(safe);
  return (
    <AuthLayout
      title="Enter your authenticator code"
      subtitle="Your role needs a second step. Open your authenticator app and type the current 6-digit code."
      footer={<Link className="font-medium text-accent-strong underline-offset-4 hover:underline" href="/app">Back to MEDIQ</Link>}
    >
      <MfaChallenge next={safe} />
    </AuthLayout>
  );
}
