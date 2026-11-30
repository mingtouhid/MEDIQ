"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import type { CaseFindingState } from "@/lib/clinical/shared";
import { saveToolSessionAction, type ToolSaveState } from "../actions";

const MSE_DOMAINS = [
  { key: "appearance", label: "1. Appearance & behaviour", placeholder: "Grooming, eye contact, psychomotor agitation/retardation, catatonia clues" },
  { key: "speech", label: "2. Speech", placeholder: "Rate, volume, tone, latency, fluency" },
  { key: "mood_affect", label: "3. Mood & affect", placeholder: "Subjective mood, objective range/reactivity/congruence" },
  { key: "thought_form", label: "4. Thought form", placeholder: "Linearity, flight of ideas, loosening of associations, tangentiality" },
  { key: "thought_content", label: "5. Thought content", placeholder: "Delusions, obsessions, passive phenomena, suicidal/homicidal ideation" },
  { key: "perception", label: "6. Perception", placeholder: "Auditory/visual/tactile hallucinations, illusions, depersonalisation" },
  { key: "cognition", label: "7. Cognition & orientation", placeholder: "Consciousness, orientation TPP, attention/concentration, memory" },
  { key: "insight", label: "8. Insight", placeholder: "Awareness of illness, attribution, treatment collaboration" },
  { key: "judgement", label: "9. Judgement", placeholder: "Recent decision-making & impulse control" },
  { key: "risk", label: "10. Immediate safety & risk screen", placeholder: "Self-harm, aggression, self-neglect, acute vulnerability" },
] as const;

export function DigitalMseForm({
  cases,
  signedIn,
}: {
  cases: Array<{ id: string; title: string }>;
  signedIn: boolean;
}) {
  const [title, setTitle] = useState("Digital MSE Assessment");
  const [caseId, setCaseId] = useState("");
  const [entries, setEntries] = useState<Record<string, { state: CaseFindingState; note: string }>>(() =>
    Object.fromEntries(MSE_DOMAINS.map((d) => [d.key, { state: "not_assessed" as CaseFindingState, note: "" }])),
  );
  const [saveState, saveAction, pending] = useActionState<ToolSaveState, FormData>(saveToolSessionAction, {});

  const assessedCount = Object.values(entries).filter((e) => e.state === "present" || e.state === "absent").length;
  const unassessedCount = Object.values(entries).filter((e) => e.state === "not_assessed" || e.state === "unknown").length;

  const summary = MSE_DOMAINS.map((d) => {
    const e = entries[d.key];
    return `${d.label}: [${e.state.toUpperCase()}]${e.note.trim() ? ` ${e.note.trim()}` : ""}`;
  }).join("\n");

  return (
    <form action={saveAction} className="space-y-6">
      <input type="hidden" name="toolSlug" value="digital-mse" />
      <input type="hidden" name="interpretation" value={`MSE recorded: ${assessedCount}/10 assessed (${unassessedCount} unassessed/unknown).`} />
      <input type="hidden" name="severityBand" value={`${assessedCount}/10 domains assessed`} />
      <input type="hidden" name="responsesJson" value={JSON.stringify(entries)} />
      <input type="hidden" name="notes" value={summary} />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="mse-title" className="mb-1 block text-xs font-medium text-muted">Anonymised MSE title</label>
            <input id="mse-title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} required />
          </div>
          <div>
            <label htmlFor="mse-case" className="mb-1 block text-xs font-medium text-muted">Attach to clinical case (optional)</label>
            <select id="mse-case" name="caseId" value={caseId} onChange={(e) => setCaseId(e.target.value)} className={inputClass}>
              <option value="">Personal Tools log only</option>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {MSE_DOMAINS.map((d) => {
          const item = entries[d.key];
          return (
            <Card key={d.key} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">{d.label}</h2>
                <select
                  value={item.state}
                  aria-label={`State for ${d.label}`}
                  onChange={(e) =>
                    setEntries((prev) => ({
                      ...prev,
                      [d.key]: { ...prev[d.key], state: e.target.value as CaseFindingState },
                    }))
                  }
                  className="h-9 rounded-lg border border-border bg-surface px-2 text-xs"
                >
                  <option value="not_assessed">Not assessed</option>
                  <option value="present">Positive finding present</option>
                  <option value="absent">Assessed normal / absent</option>
                  <option value="unknown">Unknown / unable to assess</option>
                  <option value="contradictory">Contradictory</option>
                </select>
              </div>
              <textarea
                rows={2}
                placeholder={d.placeholder}
                value={item.note}
                onChange={(e) =>
                  setEntries((prev) => ({
                    ...prev,
                    [d.key]: { ...prev[d.key], note: e.target.value },
                  }))
                }
                className={`${inputClass} min-h-20 py-2 text-xs`}
              />
            </Card>
          );
        })}
      </div>

      <Card>
        {saveState.error && <p role="alert" className="mb-3 text-xs text-danger">{saveState.error}</p>}
        {saveState.ok && <p role="status" className="mb-3 text-xs text-accent-strong">{saveState.ok}</p>}
        <Button type="submit" disabled={!signedIn || pending}>
          {pending ? "Saving MSE…" : "Save Digital MSE record"}
        </Button>
      </Card>
    </form>
  );
}
