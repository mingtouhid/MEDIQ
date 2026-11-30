import { PageHeader, Card } from "@/components/ui/page-header";
import { LearnTabs } from "@/components/learn/learn-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SpacedRepetitionDeck, type FlashcardItem } from "./flashcards";

export const metadata = { title: "Learn · Spaced repetition" };

export default async function RevisionPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  let cards: FlashcardItem[] = [];
  if (signedIn && supabase) {
    const { data } = await supabase
      .from("revision_items")
      .select("id, front_prompt, back_answer, source_kind, ease_factor, interval_days, repetitions, due_at")
      .order("due_at", { ascending: true })
      .limit(100);
    cards = (data ?? []) as FlashcardItem[];
  }

  return (
    <>
      <PageHeader
        eyebrow="Long-Term Retention"
        title="Spaced repetition flashcards (SM-2)"
        description="Deterministic SuperMemo-2 scheduling automatically collecting missed MCQs alongside custom clinical pearls."
      />
      <LearnTabs />
      {!signedIn && <Card className="mb-4 text-sm text-muted">Sign in to review and schedule flashcards.</Card>}
      <SpacedRepetitionDeck cards={cards} signedIn={signedIn} />
    </>
  );
}
