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
        <p className="mb-5 rounded-lg bg-accent-soft p-3 text-sm text-accent-strong">
          Preview mode: sign-in needs a Supabase project. <Link className="font-medium underline" href="/app">Explore the app shell</Link> instead.
        </p>
      )}
      <SignInForm next={safe} disabled={!isSupabaseConfigured} />
    </AuthLayout>
  );
}
