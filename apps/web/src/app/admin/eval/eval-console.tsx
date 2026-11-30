"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Play, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import type { EvalSuiteReport } from "@/lib/eval/runner";
import { recordEvaluationRunAction, type EvalRunActionState } from "./actions";

export function EvalConsole({ initialReport }: { initialReport: EvalSuiteReport }) {
  const [state, action, pending] = useActionState<EvalRunActionState, FormData>(
    recordEvaluationRunAction,
    {},
  );
  const [notes, setNotes] = useState("");
  const report = state.report ?? initialReport;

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
