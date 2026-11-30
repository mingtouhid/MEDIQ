"use client";

import { useState } from "react";
import { CheckCircle2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import {
  INTERACTIVE_SCALES,
  interpretRestrictedExternalScore,
  scoreInteractiveScale,
  type InteractiveScaleDef,
  type ScaleEvaluationResult,
} from "@/lib/tools/scales";

export function RatingScaleRunner({
  slug,
  restricted,
  cases,
  signedIn,
}: {
  slug: string;
  restricted: boolean;
  cases: Array<{ id: string; title: string }>;
  signedIn: boolean;
}) {
  const interactiveDef = INTERACTIVE_SCALES[slug as InteractiveScaleDef["slug"]] ?? null;

  const [responses, setResponses] = useState<Record<string, number>>(() => {
    if (!interactiveDef) return {};
    return Object.fromEntries(interactiveDef.items.map((item) => [item.key, item.options[0].score]));
  });
  const [externalScore, setExternalScore] = useState("");
  const [caseId, setCaseId] = useState("");
  const [title, setTitle] = useState(`${slug.toUpperCase()} Assessment`);
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<ScaleEvaluationResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const computeAndSave = async (persist: boolean) => {
    setErrorMsg(null);
    setStatusMsg(null);
    let localRes: ScaleEvaluationResult;
    try {
      if (restricted) {
        const parsed = Number(externalScore);
        if (!externalScore.trim() || Number.isNaN(parsed)) {
          throw new Error("Enter the numerical total obtained from your licensed paper/institutional form.");
        }
        localRes = interpretRestrictedExternalScore(slug as "panss" | "moca" | "mmse", parsed);
      } else if (interactiveDef) {
        localRes = scoreInteractiveScale(interactiveDef.slug, responses);
      } else {
        throw new Error("Unsupported scale.");
      }
      setResult(localRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not score scale.");
      return;
    }

    if (!persist || !signedIn) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/tools/scales/${encodeURIComponent(slug)}/score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(restricted ? { externalScore: Number(externalScore) } : { responses }),
          saveSession: true,
          caseId: caseId || null,
          title,
          notes,
        }),
      });
      const json = (await res.json()) as { success: boolean; error?: { message: string } };
      if (!json.success) {
        setErrorMsg(json.error?.message || "Could not save scale session.");
      } else {
        setStatusMsg("Deterministic score saved to your Tools assessment history.");
      }
    } catch {
      setErrorMsg("Network error saving assessment.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {restricted ? (
        <Card className="space-y-4">
          <div className="flex items-center gap-2 text-[var(--st-unknown)]">
            <Lock aria-hidden className="size-4" />
            <h2 className="text-base font-semibold">Copyright-protected instrument — external score log only</h2>
          </div>
          <p className="text-sm text-muted">
            Per MEDIQ clinical copyright governance, verbatim test items for {slug.toUpperCase()} are not reproduced without third-party licence verification. You can deterministically interpret and save totals obtained from your licensed institutional form.
          </p>
          <div className="max-w-xs">
            <label htmlFor="ext-score" className="mb-1 block text-xs font-medium text-muted">
              Licensed {slug.toUpperCase()} total score
            </label>
            <input
              id="ext-score"
              type="number"
              value={externalScore}
              onChange={(e) => setExternalScore(e.target.value)}
              placeholder={slug === "panss" ? "30–210" : "0–30"}
              className={inputClass}
            />
          </div>
        </Card>
      ) : (
        interactiveDef && (
          <Card className="space-y-4">
            <h2 className="text-base font-semibold">{interactiveDef.title} items</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {interactiveDef.items.map((item) => (
                <div key={item.key} className="rounded-xl border border-border p-3">
                  <label htmlFor={`item-${item.key}`} className="block text-sm font-medium">{item.label}</label>
                  <p className="mt-0.5 mb-2 text-[11px] text-muted">{item.anchorHint}</p>
                  <select
                    id={`item-${item.key}`}
                    value={responses[item.key] ?? item.options[0].score}
                    onChange={(e) => setResponses((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))}
                    className={inputClass}
                  >
                    {item.options.map((opt) => (
                      <option key={opt.score} value={opt.score}>{opt.text}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </Card>
        )
      )}

      <Card className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="scale-title" className="mb-1 block text-xs font-medium text-muted">Session label</label>
            <input id="scale-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="scale-case" className="mb-1 block text-xs font-medium text-muted">Attach to clinical case (optional)</label>
            <select id="scale-case" value={caseId} onChange={(e) => setCaseId(e.target.value)} className={inputClass}>
              <option value="">Save to personal history only</option>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
        </div>
        <input
          placeholder="Optional anonymised clinician observation note"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={inputClass}
        />

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => computeAndSave(false)}>
            Score deterministically
          </Button>
          {signedIn && (
            <Button type="button" disabled={saving} onClick={() => computeAndSave(true)}>
              {saving ? "Saving…" : "Score & save session"}
            </Button>
          )}
        </div>

        {errorMsg && <p role="alert" className="text-xs text-danger">{errorMsg}</p>}
        {statusMsg && <p role="status" className="text-xs text-accent-strong">{statusMsg}</p>}

        {result && (
          <div className="rounded-xl border border-border bg-surface-2 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg font-semibold">
                Score: {result.rawScore} / {result.maxScore}
              </p>
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent-strong">
                <CheckCircle2 aria-hidden className="size-3.5" />
                {result.screenPositive ? "Clinical threshold reached" : "Below screen threshold"}
              </span>
            </div>
            <p className="text-sm font-medium">{result.severityBand}</p>
            <p className="text-xs text-muted">{result.interpretation}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
