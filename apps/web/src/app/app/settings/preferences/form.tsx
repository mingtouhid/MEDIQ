"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { updatePreferences, type PreferencesState } from "./actions";

export type UserPreferences = {
  default_knowledge_mode: "clinical" | "academic";
  compact_density: boolean;
  confirm_before_ai: boolean;
};

export function PreferencesForm({ prefs, disabled }: { prefs: UserPreferences; disabled: boolean }) {
  const [state, action, pending] = useActionState<PreferencesState, FormData>(updatePreferences, {});

  return (
    <form action={action} className="space-y-6">
      <fieldset>
        <legend className="text-sm font-medium">Default Knowledge reading mode</legend>
        <p className="mt-1 text-xs text-muted">Choose how psychiatry topics open first. You can always switch modes on any topic page.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input
              type="radio"
              name="default_knowledge_mode"
              value="clinical"
              defaultChecked={prefs.default_knowledge_mode === "clinical"}
              disabled={disabled}
              className="mt-0.5 size-4 accent-[var(--accent)]"
            />
            <span>
              <span className="block font-medium">Clinical mode</span>
              <span className="text-xs text-muted">Fast ward overview, criteria, differentials, red flags</span>
            </span>
          </label>
          <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input
              type="radio"
              name="default_knowledge_mode"
              value="academic"
              defaultChecked={prefs.default_knowledge_mode === "academic"}
              disabled={disabled}
              className="mt-0.5 size-4 accent-[var(--accent)]"
            />
            <span>
              <span className="block font-medium">Academic mode</span>
              <span className="text-xs text-muted">Detailed neurobiology, nuances, evidence and references</span>
            </span>
          </label>
        </div>
      </fieldset>

      <div className="space-y-3 border-t border-border pt-5">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="compact_density"
            defaultChecked={prefs.compact_density}
            disabled={disabled}
            className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
          />
          <span>
            <span className="block font-medium">Compact clinical tables</span>
            <span className="text-xs text-muted">Use tighter padding in differential and audit tables on desktop screens.</span>
          </span>
        </label>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="confirm_before_ai"
            defaultChecked={prefs.confirm_before_ai}
            disabled={disabled}
            className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]"
          />
          <span>
            <span className="block font-medium">Show anonymisation reminder before AI reasoning</span>
            <span className="text-xs text-muted">Confirm no patient identifiers are present before starting a case analysis.</span>
          </span>
        </label>
      </div>

      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-accent-strong">Preferences saved.</p>}
      <Button type="submit" disabled={disabled || pending}>{pending ? "Saving…" : "Save preferences"}</Button>
    </form>
  );
}
