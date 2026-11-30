export type Sm2Result = {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: Date;
};

/**
 * Deterministic SuperMemo-2 (SM-2) Spaced Repetition scheduler (CLAUDE.md rule 5).
 * quality: 0 (total blackout) .. 5 (perfect rapid recall).
 */
export function calculateSm2Next(params: {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  quality: 0 | 1 | 2 | 3 | 4 | 5;
  now?: Date;
}): Sm2Result {
  const { quality } = params;
  if (quality < 0 || quality > 5 || !Number.isInteger(quality)) {
    throw new Error("SM-2 quality must be an integer between 0 and 5.");
  }

  let nextEase = params.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (nextEase < 1.3) nextEase = 1.3;
  if (nextEase > 4.0) nextEase = 4.0;
  nextEase = Number(nextEase.toFixed(2));

  let nextInterval: number;
  let nextReps: number;

  if (quality < 3) {
    nextReps = 0;
    nextInterval = 1;
  } else {
    nextReps = params.repetitions + 1;
    if (nextReps === 1) {
      nextInterval = 1;
    } else if (nextReps === 2) {
      nextInterval = 6;
    } else {
      nextInterval = Math.round(Math.max(params.intervalDays, 1) * nextEase);
    }
  }

  const baseDate = params.now ? new Date(params.now.getTime()) : new Date();
  const nextReviewAt = new Date(baseDate.getTime() + nextInterval * 86_400_000);

  return {
    easeFactor: nextEase,
    intervalDays: nextInterval,
    repetitions: nextReps,
    nextReviewAt,
  };
}
