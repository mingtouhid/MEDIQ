import Link from "next/link";
import { PageHeader, Card } from "@/components/ui/page-header";
import { LearnTabs } from "@/components/learn/learn-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { McqRunner, type McqItem } from "./mcq-runner";

export const metadata = { title: "Learn · MCQs & vignettes" };

export default async function LearnMcqPage({ searchParams }: PageProps<"/app/learn/mcq">) {
  const { type } = await searchParams;
  const activeType = type === "mcq" || type === "vignette" ? type : "";

  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  let questions: McqItem[] = [];
  if (signedIn && supabase) {
    const req = supabase
      .from("questions")
      .select(
        "id, question_type, difficulty, stem, clinical_vignette, source_citation, content_categories(name), question_options(id, option_label, option_text, sort_order)",
      )
      .eq("status", "published")
      .in("question_type", activeType ? [activeType] : ["mcq", "vignette"])
      .order("created_at", { ascending: true })
      .limit(50);

    const { data } = await req;
    questions = (data ?? []).map((row) => ({
      id: row.id,
      question_type: row.question_type,
      difficulty: row.difficulty,
      stem: row.stem,
      clinical_vignette: row.clinical_vignette,
      source_citation: row.source_citation,
      categoryName: (row.content_categories as unknown as { name: string } | null)?.name ?? "Psychiatry",
      options: ((row.question_options ?? []) as Array<{ id: string; option_label: string; option_text: string; sort_order: number }>)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(({ id, option_label, option_text }) => ({ id, option_label, option_text })),
    }));
  }

  return (
    <>
      <PageHeader
        eyebrow="Postgraduate Question Bank"
        title="MCQs &amp; Clinical Vignettes"
        description="Server-graded postgraduate Psychiatry MCQs with cited rationales and automatic capture of missed items into your Incorrect Notebook."
      />
      <LearnTabs />

      <div className="mb-4 flex flex-wrap gap-2">
        {[
          { label: "All items", href: "/app/learn/mcq", active: !activeType },
          { label: "Clinical vignettes", href: "/app/learn/mcq?type=vignette", active: activeType === "vignette" },
          { label: "Single-best-answer MCQs", href: "/app/learn/mcq?type=mcq", active: activeType === "mcq" },
        ].map((f) => (
          <Link
            key={f.href}
            href={f.href}
            className={`min-h-10 inline-flex items-center rounded-lg border px-3 text-xs font-medium ${
              f.active ? "border-accent bg-accent-soft text-accent-strong" : "border-border bg-surface text-muted hover:text-text"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {!signedIn ? (
        <Card className="text-sm text-muted">Sign in to practise graded MCQs and unlock explanations.</Card>
      ) : (
        <McqRunner questions={questions} />
      )}
    </>
  );
}
