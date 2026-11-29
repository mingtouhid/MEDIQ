"use client";

import { useState } from "react";
import { GitBranch, CheckCircle2 } from "lucide-react";

export type DecisionBranch = {
  step: string;
  options: string[];
};

export function PathwayDecisionExplorer({ branches }: { branches: DecisionBranch[] }) {
  const [selectedStep, setSelectedStep] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(branches[0]?.options[0] ?? null);

  if (branches.length === 0) {
    return <p className="text-sm text-muted">No interactive decision branches defined for this pathway.</p>;
  }

  const activeBranch = branches[selectedStep] ?? branches[0];

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Pathway decision steps" className="flex flex-wrap gap-2">
        {branches.map((b, idx) => {
          const active = idx === selectedStep;
          return (
            <button
              key={b.step}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedStep(idx);
                setSelectedOption(b.options[0] ?? null);
              }}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                active ? "border-accent bg-accent-soft text-accent-strong" : "border-border bg-surface text-muted hover:text-text"
              }`}
            >
              <GitBranch aria-hidden className="size-3.5" />
              Step {idx + 1}: {b.step}
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-border bg-surface-2 p-4">
        <p className="text-xs font-semibold text-muted uppercase">Branch point · {activeBranch.step}</p>
        <ul className="mt-3 space-y-2">
          {activeBranch.options.map((opt) => {
            const active = selectedOption === opt;
            return (
              <li key={opt}>
                <button
                  type="button"
                  onClick={() => setSelectedOption(opt)}
                  className={`flex w-full items-start gap-2.5 rounded-lg border p-3 text-left text-sm transition-colors ${
                    active ? "border-accent bg-surface font-medium" : "border-border bg-surface/60 text-muted hover:text-text"
                  }`}
                >
                  <CheckCircle2 aria-hidden className={`mt-0.5 size-4 shrink-0 ${active ? "text-accent" : "text-muted"}`} />
                  <span>{opt}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
