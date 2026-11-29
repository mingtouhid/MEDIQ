"use client";

import { useActionState } from "react";
import { resolveDataRequest, type ResolveRequestState } from "./actions";

export function RequestStatusControls({ requestId, status }: { requestId: string; status: string }) {
  const [state, action, pending] = useActionState<ResolveRequestState, FormData>(resolveDataRequest, {});

  if (status === "completed" || status === "rejected") {
    return <span className="text-xs text-muted capitalize">{status}</span>;
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {status === "received" && (
          <form action={action}>
            <input type="hidden" name="requestId" value={requestId} />
            <input type="hidden" name="status" value="in_progress" />
            <button type="submit" disabled={pending} className="min-h-9 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-surface-2 disabled:opacity-50">
              Start review
            </button>
          </form>
        )}
        <form action={action}>
          <input type="hidden" name="requestId" value={requestId} />
          <input type="hidden" name="status" value="completed" />
          <button type="submit" disabled={pending} className="min-h-9 rounded-lg bg-accent px-2.5 text-xs font-medium text-on-accent hover:bg-accent-strong disabled:opacity-50">
            Mark completed
          </button>
        </form>
        <form action={action}>
          <input type="hidden" name="requestId" value={requestId} />
          <input type="hidden" name="status" value="rejected" />
          <button type="submit" disabled={pending} className="min-h-9 rounded-lg border border-border px-2.5 text-xs font-medium text-danger hover:bg-surface-2 disabled:opacity-50">
            Reject
          </button>
        </form>
      </div>
      {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-xs text-accent-strong">{state.ok}</p>}
    </div>
  );
}
