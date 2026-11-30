import Link from "next/link";
import { ArrowRight, BookOpen, Brain, CheckCircle2, Clock, GraduationCap, MessageSquare } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { LearnTabs } from "@/components/learn/learn-tabs";
import { buttonClass, Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { GoalForm } from "./goal-form";
import { toggleLearningGoalFormAction } from "./actions";

export const metadata = { title: "Learn · Postgraduate analytics" };

type AttemptStatRow = {
  is_correct: boolean;
  duration_seconds: number;
  questions: { content_categories: { name: string } | null } | null;
};

export default async function LearnHomePage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  let totalAttempts = 0;
  let correctAttempts = 0;
  let studyMinutes = 0;
  let completedTopics = 0;
  let dueRevisionCount = 0;
  let vivaCompletedCount = 0;
  let weakAreas: Array<{ name: string; accuracy: number; total: number }> = [];
  let goals: Array<{ id: string; title: string; target_questions_wk: number; target_date: string | null; is_completed: boolean }> = [];

  if (signedIn && supabase) {
    const [attRes, topicRes, revRes, vivaRes, goalsRes] = await Promise.all([
      supabase
        .from("user_attempts")
        .select("is_correct, duration_seconds, questions(content_categories(name))")
        .eq("user_id", viewer.id)
        .limit(500),
      supabase.from("learning_topics").select("completed, time_spent_seconds").eq("user_id", viewer.id),
      supabase.from("revision_items").select("id, due_at").lte("due_at", new Date().toISOString()),
      supabase.from("viva_sessions").select("id, status").eq("status", "completed"),
      supabase.from("learning_goals").select("id, title, target_questions_wk, target_date, is_completed").order("created_at", { ascending: false }),
    ]);

    const attempts = (attRes.data ?? []) as unknown as AttemptStatRow[];
    totalAttempts = attempts.length;
    correctAttempts = attempts.filter((a) => a.is_correct).length;
    const attemptSecs = attempts.reduce((s, a) => s + (a.duration_seconds ?? 0), 0);

    const catStats = new Map<string, { ok: number; total: number }>();
    for (const a of attempts) {
      const cat = a.questions?.content_categories?.name ?? "Psychiatry";
      const cur = catStats.get(cat) ?? { ok: 0, total: 0 };
      cur.total += 1;
      if (a.is_correct) cur.ok += 1;
      catStats.set(cat, cur);
    }
    weakAreas = Array.from(catStats.entries())
      .map(([name, st]) => ({ name, accuracy: Math.round((st.ok / st.total) * 100), total: st.total }))
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 5);

    const topicsData = topicRes.data ?? [];
    completedTopics = topicsData.filter((t) => t.completed).length;
    const topicSecs = topicsData.reduce((s, t) => s + (t.time_spent_seconds ?? 0), 0);
    studyMinutes = Math.round((attemptSecs + topicSecs) / 60);

    dueRevisionCount = (revRes.data ?? []).length;
    vivaCompletedCount = (vivaRes.data ?? []).length;
    goals = (goalsRes.data ?? []) as typeof goals;
  }

  const accuracyPct = totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 0;

  return (
    <>
      <PageHeader
        eyebrow="Postgraduate Psychiatry Learning"
        title="Learn &amp; Exam Preparation"
        description="Clinical vignettes, MCQs, adaptive Viva/OSCE/short-case examiner, SM-2 spaced repetition and personal revision analytics."
        actions={
          <Link href="/app/learn/mcq" className={buttonClass("primary")}>
            Start practice MCQs
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        }
      />
      <LearnTabs />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-center gap-2 text-xs text-muted uppercase">
            <GraduationCap aria-hidden className="size-4 text-accent" />
            Question accuracy
          </div>
          <p className="mt-2 text-2xl font-semibold">{totalAttempts > 0 ? `${accuracyPct}%` : "—"}</p>
          <p className="mt-1 text-xs text-muted">{correctAttempts} / {totalAttempts} attempts</p>
        </Card>
        <Card>
          <div className="flex items-center gap-2 text-xs text-muted uppercase">
            <Brain aria-hidden className="size-4 text-accent" />
            Cards due now (SM-2)
          </div>
          <p className="mt-2 text-2xl font-semibold">{dueRevisionCount}</p>
          <Link href="/app/learn/revision" className="mt-1 inline-block text-xs font-medium text-accent-strong hover:underline">
            Review flashcard deck
          </Link>
        </Card>
        <Card>
          <div className="flex items-center gap-2 text-xs text-muted uppercase">
            <MessageSquare aria-hidden className="size-4 text-accent" />
            Completed Vivas / OSCEs
          </div>
          <p className="mt-2 text-2xl font-semibold">{vivaCompletedCount}</p>
          <Link href="/app/learn/viva" className="mt-1 inline-block text-xs font-medium text-accent-strong hover:underline">
            Open adaptive simulator
          </Link>
        </Card>
        <Card>
          <div className="flex items-center gap-2 text-xs text-muted uppercase">
            <Clock aria-hidden className="size-4 text-accent" />
            Topics &amp; tracked time
          </div>
          <p className="mt-2 text-2xl font-semibold">{completedTopics} topics</p>
          <p className="mt-1 text-xs text-muted">{studyMinutes} logged study min</p>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <h2 className="text-base font-semibold">Weak areas &amp; recommended revision</h2>
            <p className="mt-1 text-xs text-muted">
              Analytics guide personal revision only — never a formal assessment of clinical competence (Blueprint §33).
            </p>
            {weakAreas.length === 0 ? (
              <p className="mt-4 text-sm text-muted">
                Complete MCQ or clinical vignette questions to generate personal weak-area accuracy trends.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {weakAreas.map((w) => (
                  <li key={w.name} className="rounded-xl border border-border p-3 text-sm flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{w.name}</p>
                      <p className="text-xs text-muted">{w.total} question attempt(s)</p>
                    </div>
                    <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">
                      {w.accuracy}% accuracy
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Study modules</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 text-sm">
              <Link href="/app/learn/mcq" className="rounded-xl border border-border p-4 hover:border-border-strong">
                <p className="font-semibold">MCQs &amp; Clinical Vignettes</p>
                <p className="mt-1 text-xs text-muted">Server-graded ICD-11 &amp; emergency psychiatry vignettes with distractor rationales.</p>
              </Link>
              <Link href="/app/learn/viva" className="rounded-xl border border-border p-4 hover:border-border-strong">
                <p className="font-semibold">Viva, Short/Long Case &amp; OSCE</p>
                <p className="mt-1 text-xs text-muted">7-dimension adaptive examiner feedback via mediq-intelligence.</p>
              </Link>
              <Link href="/app/learn/notebook" className="rounded-xl border border-border p-4 hover:border-border-strong">
                <p className="font-semibold">Incorrect-Question Notebook</p>
                <p className="mt-1 text-xs text-muted">Targeted log of missed questions and key clinical pearls.</p>
              </Link>
              <Link href="/app/knowledge" className="rounded-xl border border-border p-4 hover:border-border-strong">
                <span className="inline-flex items-center gap-1 font-semibold"><BookOpen aria-hidden className="size-4 text-accent" /> Psychiatry Knowledge Library</span>
                <p className="mt-1 text-xs text-muted">Switch Clinical &amp; Academic study modes and log topic completion.</p>
              </Link>
            </div>
          </Card>
        </div>

        <Card className="self-start space-y-4">
          <h2 className="text-base font-semibold">Personal study goals</h2>
          <GoalForm disabled={!signedIn} inputClass={inputClass} />
          <ul className="space-y-2 border-t border-border pt-3">
            {goals.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-border p-3 text-xs">
                <div>
                  <p className={`text-sm font-medium ${g.is_completed ? "line-through text-muted" : ""}`}>{g.title}</p>
                  <p className="text-muted">Target: {g.target_questions_wk} Qs/wk{g.target_date ? ` · Due ${g.target_date}` : ""}</p>
                </div>
                <form action={toggleLearningGoalFormAction}>
                  <input type="hidden" name="id" value={g.id} />
                  <input type="hidden" name="nextCompleted" value={String(!g.is_completed)} />
                  <Button type="submit" variant="secondary" className="min-h-9 px-2.5 text-xs">
                    <CheckCircle2 aria-hidden className="size-3.5" />
                    {g.is_completed ? "Reopen" : "Complete"}
                  </Button>
                </form>
              </li>
            ))}
            {goals.length === 0 && <li className="text-xs text-muted">No study goals set yet.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
