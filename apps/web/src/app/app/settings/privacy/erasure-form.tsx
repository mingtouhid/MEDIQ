"use client";

import { useActionState } from "react";
import { requestErasure, type ErasureState } from "./actions";
import { inputClass } from "@/components/ui/auth-card";
import { Button } from "@/components/ui/button";

export function ErasureForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<ErasureState, FormData>(requestErasure, {});
  if (state.ok) return <p role="status" className="text-sm text-accent-strong">Request received. We will confirm by email when your account and data have been deleted.</p>;
  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="reason" className="mb-1.5 block text-sm font-medium">Reason (optional)</label>
        <input id="reason" name="reason" maxLength={500} className={inputClass} disabled={disabled} />
      </div>
      <div>
        <label htmlFor="confirm" className="mb-1.5 block text-sm font-medium">Type DELETE to confirm</label>
        <input id="confirm" name="confirm" autoComplete="off" className={`${inputClass} max-w-48`} disabled={disabled} />
      </div>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <Button type="submit" variant="danger" disabled={disabled || pending}>{pending ? "Sending…" : "Request account deletion"}</Button>
    </form>
  );
}
