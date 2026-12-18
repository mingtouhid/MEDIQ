"use client";

import { useActionState, useDeferredValue, useMemo, useState } from "react";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { detectIdentifierWarnings } from "@/lib/ai/deidentify";
import { AGE_BANDS, CASE_SETTINGS, SEX_OPTIONS, type CaseFindingState } from "@/lib/clinical/shared";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import { createClinicalCaseAction, type IntakeActionState } from "./actions";

const STATE_OPTIONS: Array<{ value: CaseFindingState; label: string }> = [
  { value: "not_assessed", label: "Not assessed" },
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent (explicitly assessed)" },
  { value: "unknown", label: "Unknown" },
  { value: "contradictory", label: "Contradictory" },
];

export function CaseIntakeForm({
  disabled,
  requireConfirmReminder,
}: {
  disabled: boolean;
  requireConfirmReminder: boolean;
}) {
  const [state, action, pending] = useActionState<IntakeActionState, FormData>(createClinicalCaseAction, {});
  const [title, setTitle] = useState("");
  const [chief, setChief] = useState("");
  const [narrative, setNarrative] = useState("");

  const deferredTitle = useDeferredValue(title);
  const deferredChief = useDeferredValue(chief);
  const deferredNarrative = useDeferredValue(narrative);
  const piiWarnings = useMemo(
    () => detectIdentifierWarnings([deferredTitle, deferredChief, deferredNarrative]),
    [deferredTitle, deferredChief, deferredNarrative],
  );

  return (
    <form action={action} className="space-y-6">
      {piiWarnings.length > 0 && (
        <div role="alert" className="rounded-xl border border-[var(--st-contradictory)] bg-[var(--st-contradictory-bg)] p-4 text-sm text-[var(--st-contradictory)]">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle aria-hidden className="size-4 shrink-0" />
            Possible direct identifier detected ({piiWarnings.join(", ")})
          </div>
          <p className="mt-1 text-xs">
            Remove patient names, phone numbers, emails, Aadhaar/PAN, DOBs or hospital registration numbers. Any residual identifiers will also be automatically stripped by the de-identification gate before persistence or external AI calls.
          </p>
        </div>
      )}

      <Card>
        <h2 className="text-base font-semibold">Case context &amp; free-text presentation</h2>
        <p className="mt-1 text-xs text-muted">Blank structured domains remain &ldquo;Not assessed&rdquo; — never assumed absent.</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-2">
            <label htmlFor="case-title" className="mb-1 block text-xs font-medium text-muted">Anonymised case label</label>
            <input
              id="case-title"
              name="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder="e.g. Case 2026-FEP-01 · Acute confusion & rigidity"
              className={inputClass}
              disabled={disabled}
              required
            />
          </div>
          <div>
            <label htmlFor="care-setting" className="mb-1 block text-xs font-medium text-muted">Care setting</label>
            <select id="care-setting" name="care_setting" defaultValue="outpatient" className={inputClass} disabled={disabled}>
              {CASE_SETTINGS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="age-band" className="mb-1 block text-xs font-medium text-muted">Age band</label>
            <select id="age-band" name="age_band" defaultValue="adult" className={inputClass} disabled={disabled}>
              {AGE_BANDS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sex-birth" className="mb-1 block text-xs font-medium text-muted">Sex at birth</label>
            <select id="sex-birth" name="sex_at_birth" defaultValue="unspecified" className={inputClass} disabled={disabled}>
              {SEX_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="onset-duration" className="mb-1 block text-xs font-medium text-muted">Onset &amp; total duration</label>
            <input
              id="onset-duration"
              name="onset_duration"
              maxLength={400}
              placeholder="e.g. Abrupt onset over 48 hours after antipsychotic dose increase"
              className={inputClass}
              disabled={disabled}
            />
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="chief-complaint" className="mb-1 block text-xs font-medium text-muted">Chief complaint</label>
          <input
            id="chief-complaint"
            name="chief_complaint"
            value={chief}
            onChange={(e) => setChief(e.target.value)}
            maxLength={500}
            placeholder="e.g. Confusion, stiffness and elevated temperature"
            className={inputClass}
            disabled={disabled}
          />
        </div>

        <div className="mt-4">
          <label htmlFor="narrative" className="mb-1 block text-xs font-medium text-muted">Anonymised free-text clinical history</label>
          <textarea
            id="narrative"
            name="narrative"
            rows={5}
            value={narrative}
            onChange={(e) => setNarrative(e.target.value)}
            maxLength={30000}
            placeholder="Enter anonymised clinical narrative, collateral history, timeline and pertinent negatives..."
            className={`${inputClass} min-h-32 py-2.5`}
            disabled={disabled}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold">High-risk clinical triage flags (explicit state)</h2>
        <p className="mt-1 text-xs text-muted">Defaults to &ldquo;Not assessed&rdquo; until explicitly evaluated.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { name: "risk_suicidal_state", label: "Active suicidal ideation / plan / self-harm" },
            { name: "risk_aggression_state", label: "Acute agitation or aggression risk" },
            { name: "delirium_fluctuating_state", label: "Fluctuating attention / delirium features" },
            { name: "substance_intox_withdrawal_state", label: "Active substance intoxication / withdrawal" },
            { name: "catatonia_signs_state", label: "Catatonic motor signs (stupor, mutism, posturing)" },
          ].map((item) => (
            <div key={item.name} className="rounded-xl border border-border p-3">
              <label htmlFor={item.name} className="mb-1.5 block text-xs font-medium">{item.label}</label>
              <select id={item.name} name={item.name} defaultValue="not_assessed" className={inputClass} disabled={disabled}>
                {STATE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Structured Psychiatry MSE &amp; background</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="mse-app" className="mb-1 block text-xs font-medium text-muted">Appearance &amp; behaviour</label>
            <input id="mse-app" name="mse_appearance_behaviour" maxLength={600} className={inputClass} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="mse-speech" className="mb-1 block text-xs font-medium text-muted">Speech</label>
            <input id="mse-speech" name="mse_speech" maxLength={400} className={inputClass} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="mse-mood" className="mb-1 block text-xs font-medium text-muted">Mood &amp; affect</label>
            <input id="mse-mood" name="mse_mood_affect" maxLength={400} className={inputClass} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="mse-thought" className="mb-1 block text-xs font-medium text-muted">Thought form &amp; content</label>
            <input id="mse-thought" name="mse_thought" maxLength={600} className={inputClass} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="mse-perc" className="mb-1 block text-xs font-medium text-muted">Perception</label>
            <input id="mse-perc" name="mse_perception" maxLength={500} className={inputClass} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="mse-cog" className="mb-1 block text-xs font-medium text-muted">Cognition &amp; orientation</label>
            <input id="mse-cog" name="mse_cognition" maxLength={500} className={inputClass} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="mse-insight" className="mb-1 block text-xs font-medium text-muted">Insight &amp; judgement</label>
            <input id="mse-insight" name="mse_insight_judgement" maxLength={400} className={inputClass} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="vitals-sum" className="mb-1 block text-xs font-medium text-muted">Vital signs &amp; focused physical exam</label>
            <input id="vitals-sum" name="vitals_summary" maxLength={400} placeholder="Temp, HR, BP, SpO2, rigidity, clonus" className={inputClass} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="med-hist" className="mb-1 block text-xs font-medium text-muted">Current &amp; recent medications</label>
            <textarea id="med-hist" name="medication_history" rows={2} maxLength={1000} className={`${inputClass} min-h-20 py-2`} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="sub-hist" className="mb-1 block text-xs font-medium text-muted">Substance-use history &amp; last use</label>
            <textarea id="sub-hist" name="substance_history" rows={2} maxLength={800} className={`${inputClass} min-h-20 py-2`} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="psych-hist" className="mb-1 block text-xs font-medium text-muted">Past psychiatric history</label>
            <textarea id="psych-hist" name="past_psychiatric_history" rows={2} maxLength={1000} className={`${inputClass} min-h-20 py-2`} disabled={disabled} />
          </div>
          <div>
            <label htmlFor="med-comorbid" className="mb-1 block text-xs font-medium text-muted">Medical / neurological &amp; family/personal history</label>
            <textarea id="med-comorbid" name="medical_history" rows={2} maxLength={1000} className={`${inputClass} min-h-20 py-2`} disabled={disabled} />
          </div>
        </div>
      </Card>

      <Card className="border-accent/40 bg-accent-soft/40">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="anonymisation_confirmed"
            required
            disabled={disabled}
            className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
          />
          <span>
            <span className="flex items-center gap-1.5 font-semibold text-text">
              <ShieldCheck aria-hidden className="size-4 text-accent" />
              Confirm de-identification {requireConfirmReminder ? "(mandatory safety gate)" : ""}
            </span>
            <span className="mt-0.5 block text-xs text-muted">
              I confirm this intake contains no names, telephone numbers, email addresses, government IDs, exact dates of birth or hospital registration numbers.
            </span>
          </span>
        </label>
        {state.error && <p role="alert" className="mt-3 text-sm text-danger">{state.error}</p>}
        <div className="mt-4">
          <Button type="submit" disabled={disabled || pending}>
            {pending ? "Creating case & screening red flags…" : "Save anonymised case & open Case Solver"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
