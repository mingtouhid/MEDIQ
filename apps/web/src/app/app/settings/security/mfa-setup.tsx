"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldAlert, Smartphone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";

type Factor = { id: string; friendly_name?: string | null; status: string; created_at: string };
type Enrolment = { factorId: string; qr: string; secret: string };

/**
 * Authenticator-app (TOTP) enrolment using Supabase Auth MFA.
 * Privileged permissions (editor/admin) only count in a session verified with this code
 * (private.has_permission checks aal2), so this is required for those roles.
 */
export function MfaSetup({ required }: { required: boolean }) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [aal, setAal] = useState<{ current: string | null; next: string | null }>({ current: null, next: null });
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const fetchState = useCallback(async () => {
    if (!supabase) return null;
    const [{ data: f }, { data: a }] = await Promise.all([
      supabase.auth.mfa.listFactors(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    return {
      factors: ((f?.all ?? []) as Factor[]).filter((x) => x.status === "verified"),
      aal: { current: a?.currentLevel ?? null, next: a?.nextLevel ?? null },
    };
  }, [supabase]);

  const load = useCallback(async () => {
    const s = await fetchState();
    if (s) { setFactors(s.factors); setAal(s.aal); }
  }, [fetchState]);

  useEffect(() => {
    let active = true;
    fetchState().then((s) => { if (active && s) { setFactors(s.factors); setAal(s.aal); } });
    return () => { active = false; };
  }, [fetchState]);

  async function start() {
    if (!supabase) return;
    setError(""); setBusy(true);
    // Remove abandoned, never-verified enrolments first.
    const { data: f } = await supabase.auth.mfa.listFactors();
    for (const x of (f?.all ?? []) as Factor[]) if (x.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `MEDIQ ${new Date().toISOString().slice(0, 10)}` });
    setBusy(false);
    if (error || !data) { setError("Could not start set-up. Please try again."); return; }
    setEnrolment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify() {
    if (!supabase || !enrolment) return;
    if (!/^\d{6}$/.test(code)) { setError("Enter the 6-digit code from your authenticator app."); return; }
    setError(""); setBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrolment.factorId, code });
    setBusy(false);
    if (error) { setError("That code did not match. Check the time on your phone and try the newest code."); return; }
    setEnrolment(null); setCode("");
    await load();
    router.refresh();
  }

  async function remove(id: string) {
    if (!supabase) return;
    setError(""); setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    setBusy(false);
    if (error) { setError("Removing an authenticator needs a session verified with its code. Sign in with your code first."); return; }
    await load();
    router.refresh();
  }

  if (!supabase) return <p className="text-sm text-muted">Authenticator set-up needs a connected Supabase project.</p>;
  if (factors === null) return <p className="text-sm text-muted">Loading…</p>;

  const enrolled = factors.length > 0;
  return (
    <div className="space-y-5">
      {required && !enrolled && (
        <p role="alert" className="flex gap-2 rounded-lg bg-[var(--st-unknown-bg)] p-3 text-sm text-[var(--st-unknown)]">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          Your role needs an authenticator app before you can open the admin or editor areas.
        </p>
      )}

      <div className="flex items-start gap-3">
        {enrolled ? <ShieldCheck aria-hidden className="mt-0.5 size-5 text-accent" /> : <Smartphone aria-hidden className="mt-0.5 size-5 text-muted" />}
        <div>
          <p className="text-sm font-medium">{enrolled ? "Authenticator app is on" : "Authenticator app is off"}</p>
          <p className="text-sm text-muted">
            {enrolled
              ? `This session is ${aal.current === "aal2" ? "verified with your code" : "not yet verified with your code"}.`
              : "Use Google Authenticator, Microsoft Authenticator, Authy or 1Password to add a 6-digit code at sign-in."}
          </p>
        </div>
      </div>

      {enrolled && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {factors.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <span className="text-sm">{f.friendly_name || "Authenticator"} <span className="text-muted">· added {new Date(f.created_at).toLocaleDateString("en-IN")}</span></span>
              <Button variant="secondary" disabled={busy || aal.current !== "aal2"} onClick={() => remove(f.id)}>Remove</Button>
            </li>
          ))}
        </ul>
      )}

      {!enrolled && !enrolment && <Button onClick={start} disabled={busy}>{busy ? "Starting…" : "Set up authenticator app"}</Button>}

      {enrolment && (
        <div className="grid gap-5 rounded-xl border border-border p-4 sm:grid-cols-[200px_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL from Supabase, not a remote image */}
          <img src={enrolment.qr} alt="QR code to scan with your authenticator app" className="size-48 rounded-lg bg-white p-2" />
          <div className="space-y-3">
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li>Open your authenticator app and scan this code.</li>
              <li>Can&apos;t scan? Enter this key: <code className="break-all rounded bg-surface-2 px-1.5 py-0.5 text-xs">{enrolment.secret}</code></li>
              <li>Type the 6-digit code it shows.</li>
            </ol>
            <label htmlFor="totp" className="block text-sm font-medium">6-digit code</label>
            <input id="totp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className={`${inputClass} max-w-40 tracking-[0.3em]`} />
            <div className="flex gap-2">
              <Button onClick={verify} disabled={busy}>{busy ? "Checking…" : "Turn on"}</Button>
              <Button variant="ghost" onClick={() => { setEnrolment(null); setCode(""); }}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
