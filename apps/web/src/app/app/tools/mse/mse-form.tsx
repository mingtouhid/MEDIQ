"use client";

import { useActionState } from "react";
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
  const [saveState, saveAction, pending] = useActionState<ToolSaveState, FormData>(async (prev, formData) => {
    const entries: Record<string, { state: CaseFindingState; note: string }> = {};
    let assessedCount = 0;
    let unassessedCount = 0;
    const summaryLines: string[] = [];

    for (const d of MSE_DOMAINS) {
      const rawState = String(formData.get(`state_${d.key}`) ?? "not_assessed") as CaseFindingState;
      const note = String(formData.get(`note_${d.key}`) ?? "");
      entries[d.key] = { state: rawState, note };
      if (rawState === "present" || rawState === "absent") assessedCount += 1;
      if (rawState === "not_assessed" || rawState === "unknown") unassessedCount += 1;
      summaryLines.push(`${d.label}: [${rawState.toUpperCase()}]${note.trim() ? ` ${note.trim()}` : ""}`);
    }

    formData.set("toolSlug", "digital-mse");
    formData.set("interpretation", `MSE recorded: ${assessedCount}/10 assessed (${unassessedCount} unassessed/unknown).`);
    formData.set("severityBand", `${assessedCount}/10 domains assessed`);
    formData.set("responsesJson", JSON.stringify(entries));
    formData.set("notes", summaryLines.join("\n"));

    return saveToolSessionAction(prev, formData);
  }, {});

  return (
    <form action={saveAction} className="space-y-6">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="mse-title" className="mb-1 block text-xs font-medium text-muted">Anonymised MSE title</label>
            <input id="mse-title" name="title" defaultValue="Digital MSE Assessment" className={inputClass} required />
          </div>
          <div>
            <label htmlFor="mse-case" className="mb-1 block text-xs font-medium text-muted">Attach to clinical case (optional)</label>
            <select id="mse-case" name="caseId" defaultValue="" className={inputClass}>
              <option value="">Personal Tools log only</option>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {MSE_DOMAINS.map((d) => (
          <Card key={d.key} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{d.label}</h2>
              <select
                name={`state_${d.key}`}
                defaultValue="not_assessed"
                aria-label={`State for ${d.label}`}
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
              name={`note_${d.key}`}
              rows={2}
              aria-label={`${d.label} notes`}
              placeholder={d.placeholder}
              defaultValue=""
              className={`${inputClass} min-h-20 py-2 text-xs`}
            />
          </Card>
        ))}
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
