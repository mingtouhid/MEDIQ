"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { createLearningGoalAction, type LearnActionState } from "./actions";

export function GoalForm({ disabled, inputClass }: { disabled: boolean; inputClass: string }) {
  const [state, action, pending] = useActionState<LearnActionState, FormData>(createLearningGoalAction, {});
  return (
    <form action={action} className="space-y-3">
      <input
        name="title"
        aria-label="Study goal title"
        maxLength={200}
        placeholder="e.g. Complete ICD-11 Mood Disorders + 30 MCQs"
        className={inputClass}
        disabled={disabled}
        required
      />
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="goal-weekly-target" className="mb-1 block text-[11px] text-muted">Weekly questions target</label>
          <input id="goal-weekly-target" name="target_questions_wk" type="number" min={1} max={500} defaultValue={25} className={inputClass} disabled={disabled} />
        </div>
        <div>
          <label htmlFor="goal-target-date" className="mb-1 block text-[11px] text-muted">Target date (optional)</label>
          <input id="goal-target-date" name="target_date" type="date" className={inputClass} disabled={disabled} />
        </div>
      </div>
      {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-xs text-accent-strong">{state.ok}</p>}
      <Button type="submit" disabled={disabled || pending}>{pending ? "Adding…" : "Add study goal"}</Button>
    </form>
  );
}
