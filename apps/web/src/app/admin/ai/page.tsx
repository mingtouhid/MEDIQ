import { notFound } from "next/navigation";
import { Cpu, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { getViewer, hasPermission } from "@/lib/auth";
import { hasConfiguredProviderSecret } from "@/lib/ai/providers";
import type { RegistryModelRow } from "@/lib/ai/schemas";
import { createClient } from "@/lib/supabase/server";
import { ModelGovernanceCard, type AdminModelItem } from "./ai-controls";
import { resolveSafetyEventAction } from "./actions";

export const metadata = { title: "Admin · AI & safety governance" };

export default async function AdminAiGovernancePage() {
  const viewer = await getViewer();
  const canManage = await hasPermission("ai.manage");
  if (!viewer || viewer.mode !== "signed-in" || !canManage) notFound();

  const supabase = await createClient();
  const [{ data: models }, { data: prompts }, { data: runs }, { data: safetyEvents }] = await Promise.all([
    supabase!.from("model_registry").select("*").order("is_default_for_clinical", { ascending: false }).order("id"),
    supabase!.from("prompt_versions").select("id, workflow, version, status, output_schema_version").order("workflow"),
    supabase!.from("ai_runs").select("id, workflow, risk_level, model_registry_id, status, input_tokens, output_tokens, estimated_cost_usd, latency_ms, created_at").order("created_at", { ascending: false }).limit(100),
    supabase!.from("safety_events").select("id, event_type, severity, redacted_detail, resolution_status, created_at").order("created_at", { ascending: false }).limit(50),
  ]);

  const modelItems: AdminModelItem[] = ((models ?? []) as RegistryModelRow[]).map((m) => ({
    ...m,
    secretConfigured: hasConfiguredProviderSecret(m.env_key_name, m.provider),
  }));
  const allModelIds = modelItems.map((m) => m.id);

  const runList = runs ?? [];
  const totalCost = runList.reduce((sum, r) => sum + Number(r.estimated_cost_usd ?? 0), 0);
  const totalTokens = runList.reduce((sum, r) => sum + (r.input_tokens ?? 0) + (r.output_tokens ?? 0), 0);
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata" });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-muted uppercase">Configured provider keys</p>
          <p className="mt-1 text-2xl font-semibold">
            {modelItems.filter((m) => m.secretConfigured).length} / {modelItems.length}
          </p>
          <p className="mt-1 text-xs text-muted">Keys stay in host server env vars only, never DB.</p>
        </Card>
        <Card>
          <p className="text-xs text-muted uppercase">Recent gateway runs (max 100)</p>
          <p className="mt-1 text-2xl font-semibold">{runList.length}</p>
          <p className="mt-1 text-xs text-muted">{totalTokens.toLocaleString()} tokens · est. \${totalCost.toFixed(4)}</p>
        </Card>
        <Card>
          <p className="text-xs text-muted uppercase">Open safety events</p>
          <p className="mt-1 text-2xl font-semibold">
            {(safetyEvents ?? []).filter((e) => e.resolution_status === "open").length}
          </p>
          <p className="mt-1 text-xs text-muted">Non-PHI telemetry only (PII redactions, stripped refs, red flags).</p>
        </Card>
      </div>

      <Card>
        <div className="flex items-center gap-2">
          <Cpu aria-hidden className="size-4 text-accent" />
          <h2 className="text-base font-semibold">Model registry &amp; high-risk routing</h2>
        </div>
        <p className="mt-1 text-xs text-muted">
          Enable commercial or self-hosted OpenAI-compatible models, set the high-acuity clinical default and control fallback behaviour without editing frontend code.
        </p>
        <div className="mt-4 space-y-3">
          {modelItems.map((m) => (
            <ModelGovernanceCard key={m.id} model={m} allModelIds={allModelIds} />
          ))}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2">
            <ShieldAlert aria-hidden className="size-4 text-warning" />
            <h2 className="text-base font-semibold">AI Safety &amp; Governance Events (Zero PHI)</h2>
          </div>
          <ul className="mt-4 space-y-2.5">
            {(safetyEvents ?? []).length === 0 ? (
              <li className="text-xs text-muted">No safety events recorded yet.</li>
            ) : (
              (safetyEvents ?? []).map((ev) => (
                <li key={ev.id} className="rounded-xl border border-border p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{ev.event_type}</span>
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 uppercase text-muted">{ev.severity} · {ev.resolution_status}</span>
                  </div>
                  <p className="mt-1 text-muted">{ev.redacted_detail}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-muted">{fmt.format(new Date(ev.created_at))}</span>
                    <form action={resolveSafetyEventAction} className="flex items-center gap-1.5">
                      <input type="hidden" name="eventId" value={ev.id} />
                      <select name="resolution_status" defaultValue={ev.resolution_status} className="h-9 rounded-lg border border-border bg-surface px-2 text-xs">
                        <option value="open">Open</option>
                        <option value="acknowledged">Acknowledged</option>
                        <option value="resolved">Resolved</option>
                      </select>
                      <Button type="submit" variant="secondary" className="min-h-9 px-2.5 text-xs">Update</Button>
                    </form>
                  </div>
                </li>
              ))
            )}
          </ul>
        </Card>

        <Card>
          <h2 className="text-base font-semibold">Active prompt versions &amp; operational run log</h2>
          <div className="mt-3 space-y-2 text-xs">
            {(prompts ?? []).map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-2">
                <span className="font-medium">{p.workflow} · v{p.version} ({p.output_schema_version})</span>
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-accent-strong capitalize">{p.status}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 overflow-x-auto border-t border-border pt-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-2 pr-3 font-medium">Workflow</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Model</th>
                  <th className="py-2 font-medium">Cost (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {runList.slice(0, 15).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 font-medium">{r.workflow} ({r.risk_level})</td>
                    <td className="py-2 pr-3">{r.status}</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">{r.model_registry_id ?? "deterministic"}</td>
                    <td className="py-2">${Number(r.estimated_cost_usd ?? 0).toFixed(5)}</td>
                  </tr>
                ))}
                {runList.length === 0 && (
                  <tr><td colSpan={4} className="py-4 text-center text-muted">No runs recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
