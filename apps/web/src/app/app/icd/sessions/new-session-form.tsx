"use client";

import { useActionState } from "react";
import { createCodingSession, type CodingActionState } from "./actions";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";
import { SUPPORTED_ICD_RELEASES } from "@/lib/icd/shared";

export function NewSessionForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<CodingActionState, FormData>(createCodingSession, {});
  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="session-title" className="mb-1 block text-xs font-medium text-muted">Session title</label>
        <input id="session-title" name="title" maxLength={200} placeholder="e.g. First-episode psychosis differential" className={inputClass} disabled={disabled} required />
      </div>
      <div>
        <label htmlFor="session-release" className="mb-1 block text-xs font-medium text-muted">WHO ICD-11 release</label>
        <select id="session-release" name="releaseId" defaultValue="2026-01" className={inputClass} disabled={disabled}>
          {SUPPORTED_ICD_RELEASES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="session-notes" className="mb-1 block text-xs font-medium text-muted">Notes (anonymised)</label>
        <textarea id="session-notes" name="notes" rows={3} maxLength={5000} className={`${inputClass} min-h-24 py-2`} disabled={disabled} />
        <p className="mt-1 text-xs text-muted">Do not enter patient names, phone numbers or hospital identifiers.</p>
      </div>
      {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-xs text-accent-strong">{state.ok}</p>}
      <Button type="submit" disabled={disabled || pending}>{pending ? "Creating…" : "Create session"}</Button>
    </form>
  );
}
