import Link from "next/link";
import { AuthLayout } from "@/components/ui/auth-card";
import { SignInForm } from "./form";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/auth/sign-in">) {
  const { next } = await searchParams;
  const safe = typeof next === "string" && next.startsWith("/app") ? next : "/app";
  return (
    <AuthLayout
      title="Sign in to MEDIQ"
      subtitle="Use your email and password, or get a one-time link."
      footer={<>New to MEDIQ? <Link className="font-medium text-accent-strong underline-offset-4 hover:underline" href="/auth/sign-up">Create an account</Link></>}
    >
      {!isSupabaseConfigured && (
        <p role="status" className="mb-5 rounded-lg bg-accent-soft p-3 text-sm text-accent-strong">
          Preview mode: sign-in is off because this deployment has no Supabase settings. Add
          NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to the hosting environment and redeploy, or{" "}
          <Link className="font-medium underline" href="/app">explore the app shell</Link>.
        </p>
      )}
      <SignInForm next={safe} disabled={!isSupabaseConfigured} />
    </AuthLayout>
  );
}
