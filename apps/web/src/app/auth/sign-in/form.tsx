"use client";

import { useActionState, useState } from "react";
import { signInWithPassword, sendMagicLink, type AuthState } from "@/app/auth/actions";
import { inputClass } from "@/components/ui/auth-card";
import { Button } from "@/components/ui/button";

export function SignInForm({ next, disabled }: { next: string; disabled: boolean }) {
  const [mode, setMode] = useState<"password" | "link">("password");
  const [pwState, pwAction, pwPending] = useActionState<AuthState, FormData>(signInWithPassword, {});
  const [lnState, lnAction, lnPending] = useActionState<AuthState, FormData>(sendMagicLink, {});
  const state = mode === "password" ? pwState : lnState;

  return (
    <div>
      <div role="tablist" aria-label="Sign-in method" className="mb-5 grid grid-cols-2 rounded-lg bg-surface-2 p-1 text-sm">
        {(["password", "link"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => setMode(m)}
            className={`min-h-10 rounded-md font-medium ${mode === m ? "bg-surface shadow-sm" : "text-muted"}`}>
            {m === "password" ? "Password" : "Email link"}
          </button>
        ))}
      </div>
      <form action={mode === "password" ? pwAction : lnAction} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
        </div>
        {mode === "password" && (
          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
          </div>
        )}
        {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
        {state.message && <p role="status" className="text-sm text-accent-strong">{state.message}</p>}
        <Button type="submit" className="w-full" disabled={disabled || pwPending || lnPending}>
          {mode === "password" ? (pwPending ? "Signing in…" : "Sign in") : (lnPending ? "Sending…" : "Email me a sign-in link")}
        </Button>
      </form>
    </div>
  );
}
