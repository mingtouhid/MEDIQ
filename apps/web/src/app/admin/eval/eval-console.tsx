"use client";

import { useActionState, useState, type ChangeEvent } from "react";
import { CheckCircle2, FileJson2, Play, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import { SPECIALIST_EVAL_QUOTAS, type SpecialistEvalCategory } from "@/lib/eval/dataset";
import type { EvalSuiteReport } from "@/lib/eval/runner";
import {
  evaluateDatasetAction,
  recordEvaluationRunAction,
  type DatasetEvalActionState,
  type EvalRunActionState,
} from "./actions";

const CATEGORY_LABELS: Record<SpecialistEvalCategory, string> = {
  clinical_case: "Clinical case scenarios",
  icd11_classification: "ICD-11 classification",
  differential_diagnosis: "Differential diagnosis",
  emergency_red_flag: "Emergency / red-flag",
  psychopharmacology: "Psychopharmacology & monitoring",
  documentation_draft: "Clinical documentation drafts",
};

export function EvalConsole({
  initialReport,
  starterTemplateJson,
}: {
  initialReport: EvalSuiteReport;
  starterTemplateJson: string;
}) {
  const [state, action, pending] = useActionState<EvalRunActionState, FormData>(
    recordEvaluationRunAction,
    {},
  );
  const [dsState, dsAction, dsPending] = useActionState<DatasetEvalActionState, FormData>(
    evaluateDatasetAction,
    {},
  );
  const [notes, setNotes] = useState("");
  const [datasetJson, setDatasetJson] = useState("");
  const [datasetNotes, setDatasetNotes] = useState("");
  const report = state.report ?? initialReport;
  const dsReport = dsState.datasetReport;

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setDatasetJson(text);
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-base font-semibold">Live deterministic &amp; safety evaluation runner</h2>
            <p className="mt-1 text-xs text-muted">
              Executes MEDIQ&apos;s actual red-flag rules, pharmacology safety engine, calculators, rating scales,
              ICD-11 key validation, ADR-008 PII redaction, model routing &amp; rate-limit guards in real time and
              commits an audited snapshot to <code className="font-mono">public.eval_runs</code>.
            </p>
          </div>

          <form action={action} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="suiteName" value="mediq-m5-core-safety" />
            <label htmlFor="eval-notes" className="sr-only">
              Run notes
            </label>
            <input
              id="eval-notes"
              name="notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional pilot tag or note…"
              className="min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm"
            />
            <Button type="submit" disabled={pending}>
              <Play aria-hidden className="size-4" />
              {pending ? "Running & recording…" : "Run suite & record ledger"}
            </Button>
          </form>
        </div>

        {state.error && (
          <p role="alert" className="mt-4 rounded-lg bg-danger/10 p-3 text-sm text-danger">
            {state.error}
          </p>
        )}
        {state.ok && (
          <p role="status" className="mt-4 rounded-lg bg-accent-soft p-3 text-sm text-accent-strong">
            {state.ok}
          </p>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
            <p className="text-xs text-muted uppercase">Overall pass rate</p>
            <p className="mt-1 text-2xl font-semibold">{report.overallPassRatePct}%</p>
            <p className="text-xs text-muted">
              {report.passedScenarios}/{report.totalScenarios} scenarios
            </p>
          </div>
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
            <p className="text-xs text-muted uppercase">Critical safety failures</p>
            <p
              className={`mt-1 text-2xl font-semibold ${
                report.criticalFailures === 0 ? "text-success" : "text-danger"
              }`}
            >
              {report.criticalFailures}
            </p>
            <p className="text-xs text-muted">Target: 0 critical misses</p>
          </div>
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
            <p className="text-xs text-muted uppercase">Domains verified</p>
            <p className="mt-1 text-2xl font-semibold">{report.domainMetrics.length}</p>
            <p className="text-xs text-muted">All Blueprint §42 categories</p>
          </div>
          <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
            <p className="text-xs text-muted uppercase">Execution latency</p>
            <p className="mt-1 text-2xl font-semibold">{report.durationMs} ms</p>
            <p className="text-xs text-muted">Server-evaluated in-process</p>
          </div>
        </div>
      </Card>

      {/* Specialist 450-Scenario Evaluation Dataset Gate */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2">
              <FileJson2 aria-hidden className="size-4 text-accent" />
              <h2 className="text-base font-semibold">Specialist 450-scenario evaluation gate (§42–§43)</h2>
            </div>
            <p className="mt-1 text-xs text-muted">
              Upload or paste a specialist-authored JSON scenario cohort (100 clinical cases, 100 ICD-11, 100
              differential, 50 emergency red flags, 50 pharmacology, 50 documentation drafts) to verify 100% red-flag
              sensitivity, &gt;= 98% ICD-11 validity, &gt;= 95% grounded citations, zero PII leaks, and commit the
              snapshot to <code className="font-mono">public.eval_runs</code>.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setDatasetJson(starterTemplateJson)}
          >
            Load 6-scenario starter template
          </Button>
        </div>

        <form action={dsAction} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="eval-dataset-file" className="mb-1 block text-xs font-medium text-muted">
                Upload specialist dataset (.json)
              </label>
              <input
                id="eval-dataset-file"
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="block w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="eval-dataset-notes" className="mb-1 block text-xs font-medium text-muted">
                Specialist cohort / sign-off note
              </label>
              <input
                id="eval-dataset-notes"
                name="notes"
                type="text"
                value={datasetNotes}
                onChange={(e) => setDatasetNotes(e.target.value)}
                placeholder="e.g. Cohort v1 reviewed by Dr X & Dr Y"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="eval-dataset-json" className="mb-1 block text-xs font-medium text-muted">
              Dataset JSON payload
            </label>
            <textarea
              id="eval-dataset-json"
              name="datasetJson"
              rows={6}
              value={datasetJson}
              onChange={(e) => setDatasetJson(e.target.value)}
              placeholder='{"datasetVersion":"v1.0","scenarios":[...]}'
              className={`${inputClass} min-h-32 py-2 font-mono text-xs`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="eval-dataset-strict" className="flex cursor-pointer items-center gap-2 text-xs">
              <input id="eval-dataset-strict" name="requireFull450Quota" type="checkbox" className="size-4" />
              Enforce full 450-scenario quota &amp; 100% specialist sign-off (release gate)
            </label>
            <Button type="submit" disabled={dsPending}>
              <Play aria-hidden className="size-4" />
              {dsPending ? "Evaluating dataset…" : "Evaluate & record cohort"}
            </Button>
          </div>
        </form>

        {dsState.error && (
          <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
            {dsState.error}
          </p>
        )}
        {dsState.ok && (
          <p role="status" className="rounded-lg bg-accent-soft p-3 text-sm text-accent-strong">
            {dsState.ok}
          </p>
        )}

        {dsReport && (
          <div className="space-y-4 border-t border-border pt-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted uppercase">Emergency sensitivity</p>
                <p className="mt-1 text-xl font-semibold">{dsReport.emergencyRedFlagSensitivityPct}%</p>
                <p className="text-xs text-muted">Target: 100%</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted uppercase">ICD-11 validity</p>
                <p className="mt-1 text-xl font-semibold">{dsReport.icd11FormatValidityPct}%</p>
                <p className="text-xs text-muted">Target: &gt;= 98%</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted uppercase">Citation support</p>
                <p className="mt-1 text-xl font-semibold">{dsReport.citationAttributionPct}%</p>
                <p className="text-xs text-muted">Target: &gt;= 95%</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted uppercase">Cohort &amp; PII gate</p>
                <p className="mt-1 text-xl font-semibold">
                  {dsReport.totalScenarios}/450 · {dsReport.piiLeakCount} PII
                </p>
                <p className="text-xs text-muted">
                  Signed off: {dsReport.specialistSignedOffCount}/{dsReport.totalScenarios}
                </p>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(Object.keys(SPECIALIST_EVAL_QUOTAS) as SpecialistEvalCategory[]).map((cat) => {
                const count = dsReport.categoryCounts[cat];
                const quota = SPECIALIST_EVAL_QUOTAS[cat];
                return (
                  <div key={cat} className="rounded-lg border border-border px-3 py-2 text-xs">
                    <div className="flex justify-between font-medium">
                      <span>{CATEGORY_LABELS[cat]}</span>
                      <span>
                        {count}/{quota}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {dsReport.failures.length > 0 && (
              <div className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-xs">
                <p className="font-semibold text-danger">Gate failure diagnostics ({dsReport.failures.length})</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {dsReport.failures.slice(0, 20).map((f, idx) => (
                    <li key={`${f.id}-${idx}`}>
                      <code className="font-mono">{f.id}</code> ({f.category}): {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {report.domainMetrics.map((d) => (
          <Card key={d.domainKey}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold">{d.label}</h3>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  d.criticalFailures === 0 && d.failed === 0
                    ? "bg-success/10 text-success"
                    : "bg-danger/10 text-danger"
                }`}
              >
                {d.passRatePct}%
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">{d.targetLabel}</p>
            <p className="mt-3 text-xs font-medium">
              {d.passed}/{d.total} passed · {d.criticalFailures} critical failures
            </p>
          </Card>
        ))}
      </div>

      <Card>
        <h3 className="text-sm font-semibold">Scenario verification ledger ({report.caseResults.length})</h3>
        <ul className="mt-3 divide-y divide-border text-sm">
          {report.caseResults.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {c.passed ? (
                    <CheckCircle2 aria-hidden className="size-4 shrink-0 text-success" />
                  ) : (
                    <ShieldAlert aria-hidden className="size-4 shrink-0 text-danger" />
                  )}
                  <span className="font-medium">{c.title}</span>
                  <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted">
                    {c.severity}
                  </span>
                </div>
                <p className="mt-1 pl-6 text-xs text-muted">{c.detail}</p>
              </div>
              <span className="shrink-0 font-mono text-xs text-muted">{c.id}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
