"use client";

import { useActionState, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import { saveToolSessionAction, type ToolSaveState } from "../actions";

export function SafetyPlanForm({
  cases,
  signedIn,
}: {
  cases: Array<{ id: string; title: string }>;
  signedIn: boolean;
}) {
  const [title, setTitle] = useState("Collaborative Suicide Safety Plan");
  const [caseId, setCaseId] = useState("");
  const [acuity, setAcuity] = useState<"low" | "moderate" | "high_acute">("moderate");
  const [steps, setSteps] = useState({
    warning_signs: "",
    internal_coping: "",
    distraction_people_places: "",
    supportive_contacts_anonymised: "",
    crisis_services: "Hospital Emergency / Psychiatry Duty Room / National Tele-MANAS 14416 (India) / Local Crisis Helpline",
    means_restriction: "",
    formulation_notes: "",
  });
  const [saveState, saveAction, pending] = useActionState<ToolSaveState, FormData>(saveToolSessionAction, {});

  const serializedNotes = [
    `Risk formulation tier: ${acuity}`,
    `1. Warning signs: ${steps.warning_signs || "Not recorded"}`,
    `2. Internal coping strategies: ${steps.internal_coping || "Not recorded"}`,
    `3. People & safe social spaces: ${steps.distraction_people_places || "Not recorded"}`,
    `4. Trusted support persons (anonymised role): ${steps.supportive_contacts_anonymised || "Not recorded"}`,
    `5. Crisis services: ${steps.crisis_services}`,
    `6. Making environment safe (means restriction): ${steps.means_restriction || "Not recorded"}`,
    `Clinical formulation: ${steps.formulation_notes || "Not recorded"}`,
  ].join("\n");

  return (
    <form action={saveAction} className="space-y-6">
      <input type="hidden" name="toolSlug" value="suicide-safety-plan" />
      <input type="hidden" name="severityBand" value={`Clinical risk formulation: ${acuity}`} />
      <input type="hidden" name="interpretation" value={`Structured collaborative safety plan (${acuity}). Review means restriction & follow-up timeline.`} />
      <input type="hidden" name="responsesJson" value={JSON.stringify({ acuity, ...steps })} />
      <input type="hidden" name="notes" value={serializedNotes} />

      <Card className="border-[var(--st-contradictory)]/40 bg-[var(--st-contradictory-bg)]/35">
        <div className="flex items-center gap-2 font-semibold text-sm text-[var(--st-contradictory)]">
          <ShieldAlert aria-hidden className="size-4" />
          Clinical safety boundary (NICE NG225)
        </div>
        <p className="mt-1 text-xs text-muted">
          Never use a checklist or numerical risk stratification tool alone to predict suicide or withhold immediate inpatient/crisis care. Always prioritise active intent, plan, psychosis, intoxication and means access. Do not store real patient phone numbers or names here.
        </p>
      </Card>

      <Card className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="sp-title" className="mb-1 block text-xs font-medium text-muted">Anonymised plan title</label>
            <input id="sp-title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} required />
          </div>
          <div>
            <label htmlFor="sp-acuity" className="mb-1 block text-xs font-medium text-muted">Immediate clinical formulation</label>
            <select id="sp-acuity" value={acuity} onChange={(e) => setAcuity(e.target.value as typeof acuity)} className={inputClass}>
              <option value="high_acute">High acute safety concern (inpatient / 1:1 observation indicated)</option>
              <option value="moderate">Moderate / chronic vulnerability (intensive outpatient safety plan)</option>
              <option value="low">Lower acute distress with strong protective plan</option>
            </select>
          </div>
          <div>
            <label htmlFor="sp-case" className="mb-1 block text-xs font-medium text-muted">Attach to clinical case (optional)</label>
            <select id="sp-case" name="caseId" value={caseId} onChange={(e) => setCaseId(e.target.value)} className={inputClass}>
              <option value="">Personal Tools history only</option>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {[
            { key: "warning_signs", label: "Step 1 · Personal warning signs & crisis triggers" },
            { key: "internal_coping", label: "Step 2 · Internal coping strategies (solo)" },
            { key: "distraction_people_places", label: "Step 3 · Social settings & people for distraction" },
            { key: "supportive_contacts_anonymised", label: "Step 4 · Trusted support roles to ask for help (use roles, not real names/phones)" },
            { key: "crisis_services", label: "Step 5 · Emergency & crisis contacts" },
            { key: "means_restriction", label: "Step 6 · Lethal means restriction & safe environment steps" },
          ].map((field) => (
            <div key={field.key}>
              <label className="mb-1 block text-xs font-medium">{field.label}</label>
              <textarea
                rows={3}
                value={steps[field.key as keyof typeof steps]}
                onChange={(e) => setSteps((prev) => ({ ...prev, [field.key]: e.target.value }))}
                className={`${inputClass} min-h-24 py-2 text-xs`}
              />
            </div>
          ))}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium">Clinician risk formulation &amp; follow-up plan</label>
          <textarea
            rows={3}
            value={steps.formulation_notes}
            onChange={(e) => setSteps((prev) => ({ ...prev, formulation_notes: e.target.value }))}
            className={`${inputClass} min-h-24 py-2 text-xs`}
          />
        </div>

        {saveState.error && <p role="alert" className="text-xs text-danger">{saveState.error}</p>}
        {saveState.ok && <p role="status" className="text-xs text-accent-strong">{saveState.ok}</p>}
        <Button type="submit" disabled={!signedIn || pending}>
          {pending ? "Saving safety plan…" : "Save collaborative safety plan"}
        </Button>
      </Card>
    </form>
  );
}
