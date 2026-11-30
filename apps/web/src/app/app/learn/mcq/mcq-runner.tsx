"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";

export type McqItem = {
  id: string;
  question_type: string;
  difficulty: string;
  stem: string;
  clinical_vignette: string | null;
  source_citation: string;
  categoryName: string;
  options: Array<{ id: string; option_label: string; option_text: string }>;
};

type GradeResponse = {
  attempt_id: string;
  is_correct: boolean;
  correct_option_id: string;
  correct_label: string;
  correct_rationale: string;
  distractor_notes: string;
  key_takeaways: string[];
  source_citation: string;
};

export function McqRunner({ questions }: { questions: McqItem[] }) {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [grade, setGrade] = useState<GradeResponse | null>(null);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, [idx]);

  const q = questions[idx];
  if (!q) {
    return <Card className="py-12 text-center text-sm text-muted">No published questions found for this filter.</Card>;
  }

  const submitAnswer = async () => {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    const elapsedSec = startedAtRef.current ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)) : 10;
    try {
      const res = await fetch(`/api/v1/questions/${q.id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedOptionId: selected, durationSeconds: elapsedSec, mode: "practice", addToRevisionOnMiss: true }),
      });
      const json = (await res.json()) as { success: boolean; data?: GradeResponse; error?: { message: string } };
      if (!json.success || !json.data) {
        setError(json.error?.message || "Failed to grade answer.");
      } else {
        setGrade(json.data);
      }
    } catch {
      setError("Network error submitting answer.");
    } finally {
      setSubmitting(false);
    }
  };

  const goIndex = (next: number) => {
    setIdx(next);
    setSelected("");
    setGrade(null);
    setError(null);
    startedAtRef.current = Date.now();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          Question {idx + 1} of {questions.length} · {q.categoryName} · {q.question_type} ({q.difficulty})
        </span>
        <div className="flex gap-1.5">
          <Button type="button" variant="secondary" disabled={idx === 0} onClick={() => goIndex(idx - 1)}>
            Previous
          </Button>
          <Button type="button" variant="secondary" disabled={idx >= questions.length - 1} onClick={() => goIndex(idx + 1)}>
            Next question
          </Button>
        </div>
      </div>

      <Card className="space-y-4">
        {q.clinical_vignette && (
          <div className="rounded-xl bg-surface-2 p-4 text-sm whitespace-pre-line">
            <p className="mb-1 text-xs font-semibold text-accent uppercase">Clinical vignette</p>
            {q.clinical_vignette}
          </div>
        )}

        <h2 className="text-base font-semibold">{q.stem}</h2>

        <fieldset disabled={Boolean(grade)} className="space-y-2">
          <legend className="sr-only">Answer choices</legend>
          {q.options.map((opt) => {
            const isPicked = selected === opt.id;
            const isCorrectOpt = grade?.correct_option_id === opt.id;
            const wrongPicked = grade && isPicked && !grade.is_correct;
            return (
              <label
                key={opt.id}
                className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm transition-colors ${
                  isCorrectOpt
                    ? "border-[var(--st-present)] bg-[var(--st-present-bg)]"
                    : wrongPicked
                      ? "border-[var(--st-contradictory)] bg-[var(--st-contradictory-bg)]"
                      : isPicked
                        ? "border-accent bg-accent-soft"
                        : "border-border hover:border-border-strong"
                }`}
              >
                <input
                  type="radio"
                  name={`mcq-${q.id}`}
                  value={opt.id}
                  checked={isPicked}
                  onChange={() => setSelected(opt.id)}
                  className="mt-1 size-4 accent-[var(--accent)]"
                />
                <span>
                  <strong className="mr-2 font-mono">{opt.option_label}.</strong>
                  {opt.option_text}
                </span>
              </label>
            );
          })}
        </fieldset>

        {error && <p role="alert" className="text-xs text-danger">{error}</p>}

        {!grade ? (
          <Button type="button" disabled={!selected || submitting} onClick={submitAnswer}>
            {submitting ? "Grading…" : "Submit & reveal rationale"}
          </Button>
        ) : (
          <div className="rounded-xl border border-border bg-surface-2 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              {grade.is_correct ? (
                <>
                  <CheckCircle2 aria-hidden className="size-5 text-[var(--st-present)]" />
                  <span className="text-[var(--st-present)]">Correct ({grade.correct_label})</span>
                </>
              ) : (
                <>
                  <XCircle aria-hidden className="size-5 text-[var(--st-contradictory)]" />
                  <span className="text-[var(--st-contradictory)]">
                    Incorrect — correct answer is {grade.correct_label} (added to Incorrect Notebook &amp; Spaced Repetition)
                  </span>
                </>
              )}
            </div>
            <p className="text-sm">{grade.correct_rationale}</p>
            {grade.distractor_notes && <p className="text-xs text-muted">{grade.distractor_notes}</p>}
            {grade.key_takeaways.length > 0 && (
              <ul className="list-disc space-y-1 pl-4 text-xs">
                {grade.key_takeaways.map((tk) => <li key={tk}>{tk}</li>)}
              </ul>
            )}
            <p className="text-[11px] text-muted">Source: {grade.source_citation || q.source_citation}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
