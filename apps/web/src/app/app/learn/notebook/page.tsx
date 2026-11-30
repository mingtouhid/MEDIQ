import Link from "next/link";
import { BookMarked, ArrowRight } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { LearnTabs } from "@/components/learn/learn-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Learn · Incorrect-question notebook" };

type MissedRow = {
  question_id: string;
  created_at: string;
  questions: {
    id: string;
    stem: string;
    clinical_vignette: string | null;
    source_citation: string;
    question_explanations: { correct_rationale: string; key_takeaways: string[] } | null;
  } | null;
};

export default async function IncorrectNotebookPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  const missedMap = new Map<string, MissedRow>();
  if (signedIn && supabase) {
    const { data } = await supabase
      .from("user_attempts")
      .select("question_id, created_at, questions(id, stem, clinical_vignette, source_citation, question_explanations(correct_rationale, key_takeaways))")
      .eq("user_id", viewer.id)
      .eq("is_correct", false)
      .order("created_at", { ascending: false })
      .limit(100);

    for (const row of (data ?? []) as unknown as MissedRow[]) {
      if (!missedMap.has(row.question_id)) missedMap.set(row.question_id, row);
    }
  }

  const items = Array.from(missedMap.values());

  return (
    <>
      <PageHeader
        eyebrow="Targeted Remediation"
        title="Incorrect-question notebook"
        description="Consolidated explanations and key clinical takeaways from every missed MCQ or clinical vignette."
      />
      <LearnTabs />

      {items.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted">
          <BookMarked aria-hidden className="mx-auto mb-3 size-8 text-accent" />
          No incorrect question entries yet. Practise questions under <Link href="/app/learn/mcq" className="underline">MCQs &amp; vignettes</Link> to build your error log.
        </Card>
      ) : (
        <ul className="space-y-4">
          {items.map((item) => {
            const q = item.questions;
            if (!q) return null;
            return (
              <li key={item.question_id}>
                <Card className="space-y-3">
                  {q.clinical_vignette && <p className="rounded-lg bg-surface-2 p-3 text-xs text-muted">{q.clinical_vignette}</p>}
                  <h2 className="text-base font-semibold">{q.stem}</h2>
                  {q.question_explanations && (
                    <div className="space-y-2 border-t border-border pt-3 text-sm">
                      <p>{q.question_explanations.correct_rationale}</p>
                      {q.question_explanations.key_takeaways.length > 0 && (
                        <ul className="list-disc space-y-1 pl-4 text-xs text-muted">
                          {q.question_explanations.key_takeaways.map((tk) => <li key={tk}>{tk}</li>)}
                        </ul>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>Source: {q.source_citation}</span>
                    <Link href="/app/learn/revision" className="inline-flex items-center gap-1 font-medium text-accent-strong hover:underline">
                      Review in spaced repetition <ArrowRight aria-hidden className="size-3.5" />
                    </Link>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
