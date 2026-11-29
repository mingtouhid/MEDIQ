"use client";

import { useActionState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";
import type { RegistryModelRow } from "@/lib/ai/schemas";
import { setDefaultClinicalModelAction, updateModelGovernanceAction, type AiAdminState } from "./actions";

export type AdminModelItem = RegistryModelRow & { secretConfigured: boolean };

export function ModelGovernanceCard({
  model,
  allModelIds,
}: {
  model: AdminModelItem;
  allModelIds: string[];
}) {
  const [updState, updAction, updPending] = useActionState<AiAdminState, FormData>(updateModelGovernanceAction, {});
  const [defState, defAction, defPending] = useActionState<AiAdminState, FormData>(setDefaultClinicalModelAction, {});

  return (
    <div className="rounded-xl border border-border p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-semibold text-text">{model.id}</span>
            <span className="rounded-full bg-surface-2 px-2 py-0.5 uppercase text-muted">{model.provider}</span>
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-accent-strong">
              Tier: {model.capabilities?.tier ?? "standard"}
            </span>
            {model.is_default_for_clinical && (
              <span className="rounded-full bg-[var(--st-confirmed-bg)] px-2.5 py-0.5 font-medium text-[var(--st-confirmed)]">
                Default clinical model
              </span>
            )}
          </div>
          <h3 className="mt-1.5 text-sm font-semibold">{model.display_name}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            {model.secretConfigured ? (
              <CheckCircle2 aria-hidden className="size-3.5 text-[var(--st-present)]" />
            ) : (
              <XCircle aria-hidden className="size-3.5 text-[var(--st-unknown)]" />
            )}
            Server secret `{model.env_key_name}`: {model.secretConfigured ? "Configured on host" : "Not set on host"} ·
            Input \${Number(model.input_cost_per_1m).toFixed(2)}/1M · Output \${Number(model.output_cost_per_1m).toFixed(2)}/1M
          </p>
        </div>

        {!model.is_default_for_clinical && model.is_enabled && model.clinical_eval_status === "approved_clinical" && (
          <form action={defAction}>
            <input type="hidden" name="modelId" value={model.id} />
            <Button type="submit" variant="secondary" disabled={defPending}>Set as clinical default</Button>
          </form>
        )}
      </div>

      <form action={updAction} className="grid gap-3 border-t border-border pt-3 sm:grid-cols-4 items-end">
        <input type="hidden" name="id" value={model.id} />
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Evaluation status</label>
          <select name="clinical_eval_status" defaultValue={model.clinical_eval_status} className={inputClass}>
            <option value="pending_evaluation">Pending evaluation</option>
            <option value="approved_low_risk">Approved low risk</option>
            <option value="approved_clinical">Approved clinical (high acuity)</option>
            <option value="deprecated">Deprecated</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted">Fallback peer model</label>
          <select name="fallback_model_id" defaultValue={model.fallback_model_id ?? ""} className={inputClass}>
            <option value="">None</option>
            {allModelIds
              .filter((id) => id !== model.id)
              .map((id) => (
                <option key={id} value={id}>{id}</option>
              ))}
          </select>
        </div>
        <div className="space-y-1.5 text-xs">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" name="is_enabled" defaultChecked={model.is_enabled} className="size-4 accent-[var(--accent)]" />
            Model enabled
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              name="allow_fallback_in_high_risk"
              defaultChecked={model.allow_fallback_in_high_risk}
              className="size-4 accent-[var(--accent)]"
            />
            Allow non-peer fallback
          </label>
        </div>
        <div>
          <Button type="submit" variant="secondary" className="w-full" disabled={updPending}>Save config</Button>
        </div>
      </form>

      {(updState.error || defState.error) && (
        <p role="alert" className="text-xs text-danger">{updState.error || defState.error}</p>
      )}
      {(updState.ok || defState.ok) && (
        <p role="status" className="text-xs text-accent-strong">{updState.ok || defState.ok}</p>
      )}
    </div>
  );
}
