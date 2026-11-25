"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp, type AuthState } from "@/app/auth/actions";
import { inputClass } from "@/components/ui/auth-card";
import { Button } from "@/components/ui/button";

export function SignUpForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signUp, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      <div>
        <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
      </div>
      <div>
        <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required aria-describedby="pw-hint" className={inputClass} />
        <p id="pw-hint" className="mt-1.5 text-xs text-muted">At least 10 characters.</p>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="terms" className="mt-0.5 size-5 accent-[var(--accent)]" />
        <span>I have read the <Link href="/privacy" className="font-medium text-accent-strong underline">privacy notice</Link> and understand MEDIQ is clinician-support software, not a diagnostic device.</span>
      </label>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-accent-strong">{state.message}</p>}
      <Button type="submit" className="w-full" disabled={disabled || pending}>{pending ? "Creating account…" : "Create account"}</Button>
    </form>
  );
}
