"use client";

import { useActionState, useState } from "react";
import { completeOnboarding, type OnboardingState } from "./actions";
import { inputClass } from "@/components/ui/auth-card";
import { Button } from "@/components/ui/button";

const interests = ["Psychosis", "Mood disorders", "Child and adolescent", "Old age", "Addiction", "Emergency", "Psychopharmacology", "Psychotherapy", "Forensic", "Neuropsychiatry", "Exam preparation", "Research"];

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(completeOnboarding, {});
  const [resident, setResident] = useState(true);

  return (
    <form action={action} className="space-y-8" noValidate>
      <input type="hidden" name="specialty" value="psychiatry" />
      <input type="hidden" name="preferred_language" value="en" />

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold">About you</legend>
        <div>
          <label htmlFor="display_name" className="mb-1.5 block text-sm font-medium">Display name</label>
          <input id="display_name" name="display_name" defaultValue={defaultName} autoComplete="name" className={inputClass} required />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Role (choose all that apply)</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-3 text-sm">
              <input type="checkbox" name="roles" value="resident" defaultChecked onChange={(e) => setResident(e.target.checked)} className="size-5 accent-[var(--accent)]" />
              Postgraduate resident
            </label>
            <label className="flex min-h-12 items-center gap-3 rounded-lg border border-border px-3 text-sm">
              <input type="checkbox" name="roles" value="specialist" className="size-5 accent-[var(--accent)]" />
              Practising specialist
            </label>
          </div>
          <p className="mt-1.5 text-xs text-muted">Editor and admin roles are granted by an administrator.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="specialty" className="mb-1.5 block text-sm font-medium">Specialty</label>
            <input id="specialty" value="Psychiatry" disabled className={`${inputClass} opacity-70`} />
          </div>
          {resident && (
            <div>
              <label htmlFor="training_year" className="mb-1.5 block text-sm font-medium">Training year (optional)</label>
              <select id="training_year" name="training_year" className={inputClass} defaultValue="">
                <option value="">Prefer not to say</option>
                {[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>Year {y}</option>)}
              </select>
            </div>
          )}
        </div>
        <div>
          <label htmlFor="institution" className="mb-1.5 block text-sm font-medium">Institution (optional)</label>
          <input id="institution" name="institution" autoComplete="organization" className={inputClass} />
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-base font-semibold">Areas of interest</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {interests.map((i) => (
            <label key={i} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-3.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:text-accent-strong">
              <input type="checkbox" name="interests" value={i} className="sr-only" />
              {i}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-base font-semibold">Privacy and consent</legend>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent_privacy" className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
          <span>I accept the privacy notice and understand how MEDIQ processes my account data.</span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent_no_identifiers" className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
          <span>I will not enter patient names, phone numbers, addresses, hospital numbers or other identifiers.</span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent_product_emails" className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
          <span>Optional: email me about new MEDIQ features.</span>
        </label>
      </fieldset>

      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <Button type="submit" className="w-full sm:w-auto" disabled={pending}>{pending ? "Saving…" : "Continue to MEDIQ"}</Button>
    </form>
  );
}
