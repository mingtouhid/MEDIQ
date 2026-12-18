import { notFound } from "next/navigation";
import { ClipboardCheck, DatabaseZap } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { getViewer, hasPermission } from "@/lib/auth";
import { runMediqEvaluationSuite, type EvalDomainMetric } from "@/lib/eval/runner";
import starterTemplate from "@/lib/eval/starter-template.json";
import { createClient } from "@/lib/supabase/server";
import { EvalConsole } from "./eval-console";

export const metadata = { title: "Admin · Evaluation & pilot readiness" };

const PILOT_GATES = [
  { label: "Every public table enforces RLS + owner/RBAC isolation", owner: "DB / CI (001–008)" },
  { label: "Zero browser-exposed service_role / AI / WHO credentials", owner: "Security CI scan" },
  { label: "Private routes (/app, /admin, /onboarding, /auth) emit no-store + NetworkOnly SW", owner: "next.config.ts + sw.ts" },
  { label: "Sliding-window rate limiting across AI, Viva, Search, WHO ICD & Data Export", owner: "rate-limit.ts" },
  { label: "Custom-format pg_dump -> clean restore parity drill verified", owner: "verify-backup-restore.sh" },
  { label: "Final Indian DPDP Act 2023 / Rules 2025 counsel review on /privacy notice", owner: "Pre-real-user launch gate" },
  { label: "Enable Supabase leaked-password breach check in Dashboard Auth settings", owner: "Supabase Auth Console" },
];

export default async function AdminEvalPage() {
  const viewer = await getViewer();
  const [canManageAi, canApprove] = await Promise.all([
    hasPermission("ai.manage"),
    hasPermission("content.approve"),
  ]);
  if (!viewer || viewer.mode !== "signed-in" || (!canManageAi && !canApprove)) {
    notFound();
  }

  const supabase = await createClient();
  const { data: persistedRuns } = await supabase!
    .from("eval_runs")
    .select("id, suite_name, environment, scenario_count, pass_count, critical_failures, domain_metrics, duration_ms, notes, created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  const initialReport = runMediqEvaluationSuite("mediq-m5-core-safety");
  const starterTemplateJson = JSON.stringify(starterTemplate, null, 2);
  const fmt = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  return (
    <div className="space-y-6">
      <EvalConsole initialReport={initialReport} starterTemplateJson={starterTemplateJson} />

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <div className="flex items-center gap-2">
            <DatabaseZap aria-hidden className="size-4 text-accent" />
            <h2 className="text-base font-semibold">Persisted evaluation ledger ({persistedRuns?.length ?? 0})</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Append-only MFA (aal2) evaluation snapshots stored in <code className="font-mono">public.eval_runs</code>.
          </p>
          <ul className="mt-4 divide-y divide-border text-sm">
            {(persistedRuns ?? []).map((run) => {
              const domains = Array.isArray(run.domain_metrics)
                ? (run.domain_metrics as EvalDomainMetric[]).length
                : 0;
              return (
                <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium">
                      {run.suite_name}{" "}
                      <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted">
                        {run.environment}
                      </span>
                    </p>
                    <p className="text-xs text-muted">
                      {run.pass_count}/{run.scenario_count} passed · {run.critical_failures} critical failure(s)
                      {domains ? ` · ${domains} domains` : ""} · {run.duration_ms} ms
                      {run.notes ? ` · ${run.notes}` : ""}
                    </p>
                  </div>
                  <time className="text-xs text-muted">{fmt.format(new Date(run.created_at))}</time>
                </li>
              );
            })}
            {(!persistedRuns || persistedRuns.length === 0) && (
              <li className="py-4 text-xs text-muted">
                No runs recorded to Postgres yet. Click &ldquo;Run suite &amp; record ledger&rdquo; above to commit the first snapshot.
              </li>
            )}
          </ul>
        </Card>

        <Card>
          <div className="flex items-center gap-2">
            <ClipboardCheck aria-hidden className="size-4 text-accent" />
            <h2 className="text-base font-semibold">Pilot launch readiness checklist (M5)</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Technical security/evaluation gates alongside non-technical regulatory sign-offs before clinical pilot onboarding.
          </p>
          <ul className="mt-4 divide-y divide-border text-sm">
            {PILOT_GATES.map((gate) => (
              <li key={gate.label} className="flex items-start justify-between gap-3 py-2.5">
                <span className="text-xs leading-relaxed">{gate.label}</span>
                <span className="shrink-0 rounded bg-surface-muted px-2 py-0.5 text-[11px] text-muted">
                  {gate.owner}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
