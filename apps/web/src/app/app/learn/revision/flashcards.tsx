"use client";

import { useActionState, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import { createRevisionCardAction, reviewFlashcardFormAction, type LearnActionState } from "../actions";

export type FlashcardItem = {
  id: string;
  front_prompt: string;
  back_answer: string;
  source_kind: string;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  due_at: string;
};

export function SpacedRepetitionDeck({
  cards,
  signedIn,
}: {
  cards: FlashcardItem[];
  signedIn: boolean;
}) {
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [state, action, pending] = useActionState<LearnActionState, FormData>(createRevisionCardAction, {});
  const nowIso = new Date().toISOString();
  const dueCards = cards.filter((c) => c.due_at <= nowIso);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <Card>
          <h2 className="text-base font-semibold">Due flashcards ({dueCards.length} due now · {cards.length} total)</h2>
          <p className="mt-1 text-xs text-muted">
            Scheduled via deterministic SuperMemo-2 (SM-2) intervals. Missed MCQs appear here automatically.
          </p>
        </Card>

        {dueCards.length === 0 ? (
          <Card className="py-12 text-center text-sm text-muted">
            No revision cards due right now. Answer MCQs or create a custom pearl on the right.
          </Card>
        ) : (
          dueCards.map((card) => {
            const isShown = Boolean(revealed[card.id]);
            return (
              <Card key={card.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong capitalize">
                    {card.source_kind.replace("_", " ")}
                  </span>
                  <span>
                    Interval: {card.interval_days}d · EF {Number(card.ease_factor).toFixed(2)} · Reps {card.repetitions}
                  </span>
                </div>
                <p className="text-base font-medium whitespace-pre-line">{card.front_prompt}</p>

                {!isShown ? (
                  <Button type="button" variant="secondary" onClick={() => setRevealed((p) => ({ ...p, [card.id]: true }))}>
                    <RotateCcw aria-hidden className="size-4" />
                    Show answer
                  </Button>
                ) : (
                  <div className="space-y-3 border-t border-border pt-3">
                    <p className="text-sm text-muted whitespace-pre-line">{card.back_answer}</p>
                    <form action={reviewFlashcardFormAction} className="flex flex-wrap gap-2">
                      <input type="hidden" name="id" value={card.id} />
                      {[
                        { q: 1, label: "Again (1d)" },
                        { q: 3, label: "Hard" },
                        { q: 4, label: "Good" },
                        { q: 5, label: "Easy" },
                      ].map((btn) => (
                        <Button key={btn.q} type="submit" name="quality" value={btn.q} variant={btn.q === 4 ? "primary" : "secondary"}>
                          {btn.label}
                        </Button>
                      ))}
                    </form>
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>

      <Card className="self-start">
        <h2 className="text-base font-semibold">Add custom flashcard</h2>
        <form action={action} className="mt-3 space-y-3">
          <div>
            <label htmlFor="fc-front" className="mb-1 block text-xs text-muted">Question / cue</label>
            <textarea id="fc-front" name="front_prompt" rows={3} className={`${inputClass} min-h-20 py-2`} disabled={!signedIn} required />
          </div>
          <div>
            <label htmlFor="fc-back" className="mb-1 block text-xs text-muted">Clinical pearl / answer</label>
            <textarea id="fc-back" name="back_answer" rows={4} className={`${inputClass} min-h-24 py-2`} disabled={!signedIn} required />
          </div>
          {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
          {state.ok && <p role="status" className="text-xs text-accent-strong">{state.ok}</p>}
          <Button type="submit" disabled={!signedIn || pending}>{pending ? "Adding…" : "Save flashcard"}</Button>
        </form>
      </Card>
    </div>
  );
}
