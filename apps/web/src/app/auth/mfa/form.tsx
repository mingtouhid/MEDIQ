"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";

export function MfaChallenge({ next }: { next: string }) {
  const [supabase] = useState(() => createClient());
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    if (!/^\d{6}$/.test(code)) { setError("Enter the 6-digit code from your authenticator app."); return; }
    setBusy(true); setError("");
    const { data: f } = await supabase.auth.mfa.listFactors();
    const factor = f?.totp?.[0];
    if (!factor) { setBusy(false); setError("No authenticator is set up for this account."); return; }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) { setBusy(false); setError("That code did not match. Try the newest code in your app."); return; }
    // Full navigation so the server reads the upgraded (aal2) session cookie.
    window.location.assign(next);
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <label htmlFor="code" className="mb-1.5 block text-sm font-medium">6-digit code</label>
        <input id="code" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={`${inputClass} tracking-[0.3em]`} />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? "Checking…" : "Verify"}</Button>
    </form>
  );
}
