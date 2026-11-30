"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import type { RegimenSafetyReport } from "@/lib/drugs/safety";

type DrugOption = { slug: string; generic_name: string; category: string };

export function MedicationSafetyChecker({ drugs }: { drugs: DrugOption[] }) {
  const [rows, setRows] = useState<Array<{ slug: string; dailyMg: string }>>([
    { slug: drugs[0]?.slug ?? "haloperidol", dailyMg: "" },
    { slug: drugs[1]?.slug ?? "escitalopram", dailyMg: "" },
  ]);
  const [crClLt30, setCrClLt30] = useState(false);
  const [hepaticImpairment, setHepaticImpairment] = useState(false);
  const [pregnancyOrChildbearing, setPregnancyOrChildbearing] = useState(false);
  const [elderly, setElderly] = useState(false);
  const [baselineQtcMs, setBaselineQtcMs] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<RegimenSafetyReport | null>(null);

  const runCheck = async () => {
    setError(null);
    setLoading(true);
    try {
      const regimen = rows
        .filter((r) => r.slug)
        .map((r) => ({
          slug: r.slug,
          dailyMg: r.dailyMg.trim() ? Number(r.dailyMg.trim()) : null,
        }));
      const res = await fetch("/api/v1/drugs/safety-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          regimen,
          context: {
            crClLt30,
            hepaticImpairment,
            pregnancyOrChildbearing,
            elderly,
            baselineQtcMs: baselineQtcMs.trim() ? Number(baselineQtcMs.trim()) : null,
          },
        }),
      });
      const json = (await res.json()) as { success: boolean; data?: RegimenSafetyReport; error?: { message: string } };
      if (!json.success || !json.data) {
        setError(json.error?.message || "Safety check failed.");
      } else {
        setReport(json.data);
      }
    } catch {
      setError("Network error running medication safety check.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <Card className="space-y-4 self-start">
        <div>
          <h2 className="text-base font-semibold">Regimen &amp; patient risk profile</h2>
          <p className="mt-1 text-xs text-muted">
            Deterministic rule-based checks across interactions, duplicate class therapy, QTc load, serotonergic burden, ACB score and organ ceilings. Never uses a language model.
          </p>
        </div>

        <div className="space-y-2">
          {rows.map((row, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_110px_44px] gap-2 items-center">
              <select
                value={row.slug}
                aria-label={`Medication ${idx + 1}`}
                onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, slug: e.target.value } : x)))}
                className={inputClass}
              >
                {drugs.map((d) => (
                  <option key={d.slug} value={d.slug}>{d.generic_name}</option>
                ))}
              </select>
              <input
                type="number"
                min={0.1}
                step="any"
                placeholder="mg/day"
                aria-label={`Daily mg for medication ${idx + 1}`}
                value={row.dailyMg}
                onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, dailyMg: e.target.value } : x)))}
                className={inputClass}
              />
              <button
                type="button"
                aria-label={`Remove medication ${idx + 1}`}
                onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
                className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger"
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            </div>
          ))}
          {rows.length < 10 && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRows((prev) => [...prev, { slug: drugs[0]?.slug ?? "lithium", dailyMg: "" }])}
            >
              <Plus aria-hidden className="size-4" />
              Add medication
            </Button>
          )}
        </div>

        <div className="space-y-2 border-t border-border pt-4 text-xs">
          <p className="font-semibold text-muted uppercase">Patient risk modifiers</p>
          {[
            { checked: crClLt30, set: setCrClLt30, label: "Severe renal impairment (CrCl < 30 mL/min)" },
            { checked: hepaticImpairment, set: setHepaticImpairment, label: "Clinically significant hepatic disease / cirrhosis" },
            { checked: pregnancyOrChildbearing, set: setPregnancyOrChildbearing, label: "Pregnancy or childbearing potential" },
            { checked: elderly, set: setElderly, label: "Older adult (>= 65 years)" },
          ].map((flag) => (
            <label key={flag.label} className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" checked={flag.checked} onChange={(e) => flag.set(e.target.checked)} className="size-4 accent-[var(--accent)]" />
              {flag.label}
            </label>
          ))}
          <div className="pt-1">
            <label htmlFor="baseline-qtc" className="mb-1 block text-xs text-muted">Baseline QTc (ms, optional)</label>
            <input
              id="baseline-qtc"
              type="number"
              min={250}
              max={750}
              placeholder="e.g. 465"
              value={baselineQtcMs}
              onChange={(e) => setBaselineQtcMs(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        <Button type="button" onClick={runCheck} disabled={loading || drugs.length === 0}>
          {loading ? "Evaluating regimen…" : "Run deterministic safety check"}
        </Button>
      </Card>

      <div className="space-y-4">
        {!report ? (
          <Card className="py-12 text-center text-sm text-muted">
            Select medications and click &ldquo;Run deterministic safety check&rdquo; to evaluate significant vs theoretical alerts.
          </Card>
        ) : (
          <>
            <Card>
              <h2 className="text-base font-semibold">Cumulative safety indices</h2>
              <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-[11px] text-muted uppercase">ACB burden</p>
                  <p className="mt-1 text-xl font-semibold">{report.cumulativeAcbScore}</p>
                </div>
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-[11px] text-muted uppercase">QTc agents</p>
                  <p className="mt-1 text-xl font-semibold">{report.qtRiskCount}</p>
                </div>
                <div className="rounded-xl bg-surface-2 p-3">
                  <p className="text-[11px] text-muted uppercase">Serotonergic</p>
                  <p className="mt-1 text-xl font-semibold">{report.serotonergicLoadCount}</p>
                </div>
              </div>
            </Card>

            <Card>
              <div className="flex items-center gap-2">
                <ShieldAlert aria-hidden className="size-4 text-[var(--st-contradictory)]" />
                <h2 className="text-base font-semibold">Clinically significant alerts ({report.significantAlerts.length})</h2>
              </div>
              {report.significantAlerts.length === 0 ? (
                <p className="mt-3 flex items-center gap-2 text-sm text-[var(--st-present)]">
                  <CheckCircle2 aria-hidden className="size-4" />
                  No major curated rule alerts triggered for selected regimen &amp; context.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {report.significantAlerts.map((a, idx) => (
                    <li key={`${a.code}-${idx}`} className="rounded-xl border border-[var(--st-contradictory)]/40 bg-[var(--st-contradictory-bg)]/35 p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{a.title}</span>
                        <span className="rounded-full bg-[var(--st-contradictory-bg)] px-2.5 py-0.5 font-medium uppercase text-[var(--st-contradictory)]">
                          {a.severity}
                        </span>
                      </div>
                      <p className="mt-1">{a.summary}</p>
                      <p className="mt-1 font-medium text-accent-strong">Guidance: {a.guidance}</p>
                      <p className="mt-1 text-[11px] text-muted">{a.source}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {report.theoreticalAlerts.length > 0 && (
              <Card>
                <div className="flex items-center gap-2">
                  <AlertTriangle aria-hidden className="size-4 text-warning" />
                  <h2 className="text-sm font-semibold">Theoretical / watch alerts ({report.theoreticalAlerts.length})</h2>
                </div>
                <ul className="mt-2 space-y-2 text-xs">
                  {report.theoreticalAlerts.map((a, idx) => (
                    <li key={`${a.code}-${idx}`} className="rounded-lg border border-border p-3">
                      <p className="font-semibold">{a.title}</p>
                      <p className="mt-0.5 text-muted">{a.summary}</p>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {report.monitoringChecklist.length > 0 && (
              <Card>
                <h2 className="text-sm font-semibold">Required baseline &amp; longitudinal monitoring</h2>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted">
                  {report.monitoringChecklist.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
