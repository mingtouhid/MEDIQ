import Link from "next/link";
import { AuthLayout } from "@/components/ui/auth-card";
import { SignUpForm } from "./form";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Create account" };

export default function SignUpPage() {
  return (
    <AuthLayout
      title="Create your MEDIQ account"
      subtitle="For psychiatry residents and specialists. Choosing a role does not verify professional registration."
      footer={<>Already have an account? <Link className="font-medium text-accent-strong underline-offset-4 hover:underline" href="/auth/sign-in">Sign in</Link></>}
    >
      {!isSupabaseConfigured && (
        <p role="status" className="mb-5 rounded-lg bg-accent-soft p-3 text-sm text-accent-strong">
          Preview mode: sign-up is off because this deployment has no Supabase settings. Add
          NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to the hosting environment and redeploy.
        </p>
      )}
      <SignUpForm disabled={!isSupabaseConfigured} />
    </AuthLayout>
  );
}
