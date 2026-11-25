import { Check, Minus, HelpCircle, CircleDashed, AlertTriangle, Sparkles, BadgeCheck, Quote } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Visual language for clinical information (brief 4.3 and 5.1).
 * Each state = icon + text label + colour, so meaning never depends on colour.
 * "Not assessed" is dashed and neutral so it can never be read as a negative finding.
 */
export const findingStates = {
  present: { label: "Present", icon: Check, color: "var(--st-present)", bg: "var(--st-present-bg)", dashed: false },
  absent: { label: "Absent (assessed)", icon: Minus, color: "var(--st-absent)", bg: "var(--st-absent-bg)", dashed: false },
  unknown: { label: "Unknown", icon: HelpCircle, color: "var(--st-unknown)", bg: "var(--st-unknown-bg)", dashed: false },
  not_assessed: { label: "Not assessed", icon: CircleDashed, color: "var(--st-not-assessed)", bg: "var(--st-not-assessed-bg)", dashed: true },
  contradictory: { label: "Contradictory", icon: AlertTriangle, color: "var(--st-contradictory)", bg: "var(--st-contradictory-bg)", dashed: false },
  ai_interpretation: { label: "AI interpretation", icon: Sparkles, color: "var(--st-ai)", bg: "var(--st-ai-bg)", dashed: false },
  retrieved_source: { label: "Source statement", icon: Quote, color: "var(--st-source)", bg: "var(--st-source-bg)", dashed: false },
  clinician_confirmed: { label: "Clinician-confirmed", icon: BadgeCheck, color: "var(--st-confirmed)", bg: "var(--st-confirmed-bg)", dashed: false },
} as const;

export type FindingStateKey = keyof typeof findingStates;

export function FindingStateChip({ state, className }: { state: FindingStateKey; className?: string }) {
  const s = findingStates[state];
  const Icon = s.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap",
        s.dashed ? "border-dashed" : "border-transparent",
        className,
      )}
      style={{ color: s.color, background: s.bg, borderColor: s.dashed ? s.color : undefined }}
    >
      <Icon aria-hidden className="size-3.5" strokeWidth={2.25} />
      {s.label}
    </span>
  );
}
