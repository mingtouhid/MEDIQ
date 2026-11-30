import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, BookMarked, ExternalLink, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { BookmarkButton } from "@/components/workspace/bookmark-button";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { toggleTopicStudiedAction } from "@/app/app/learn/actions";
import { Button } from "@/components/ui/button";

type LinkedIcd = { key?: string; code?: string; title: string };

type SectionRow = {
  id: string;
  mode: "clinical" | "academic";
  section_key: string;
  title: string;
  body_markdown: string;
  sort_order: number;
};

type RefRow = {
  citation_note: string | null;
  section_key: string | null;
  clinical_references: {
    id: string;
    title: string;
    publisher: string;
    source_type: string;
    publication_year: number | null;
    identifier: string | null;
    canonical_url: string | null;
    licence: string;
    evidence_level: string | null;
  } | null;
};

export async function generateMetadata({ params }: PageProps<"/app/knowledge/[slug]">) {
  const { slug } = await params;
  return { title: `Knowledge · ${slug}` };
}

export default async function TopicDetailPage({ params, searchParams }: PageProps<"/app/knowledge/[slug]">) {
  const { slug } = await params;
  const { mode: rawMode } = await searchParams;
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || viewer?.mode !== "signed-in") notFound();

  const [{ data: topic }, { data: prefRow }] = await Promise.all([
    supabase
      .from("topics")
      .select("id, slug, title, summary, status, current_version, approved_at, published_at, next_review_at, linked_icd_entities, content_categories(slug, name)")
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle(),
    supabase
      .from("user_preferences")
      .select("default_knowledge_mode")
      .eq("user_id", viewer.id)
      .maybeSingle(),
  ]);

  if (!topic) notFound();

  const activeMode: "clinical" | "academic" =
    rawMode === "academic" || rawMode === "clinical"
      ? rawMode
      : prefRow?.default_knowledge_mode === "academic"
        ? "academic"
        : "clinical";

  const [{ data: sections }, { data: refRows }, { data: bookmarkRow }, { data: studyRow }] = await Promise.all([
    supabase
      .from("topic_sections")
      .select("id, mode, section_key, title, body_markdown, sort_order")
      .eq("topic_id", topic.id)
      .order("sort_order", { ascending: true }),
    supabase
      .from("topic_references")
      .select("citation_note, section_key, clinical_references(id, title, publisher, source_type, publication_year, identifier, canonical_url, licence, evidence_level)")
      .eq("topic_id", topic.id),
    supabase
      .from("bookmarks")
      .select("id")
      .eq("owner_id", viewer.id)
      .eq("kind", "topic")
      .eq("ref", topic.slug)
      .maybeSingle(),
    supabase
      .from("learning_topics")
      .select("completed, time_spent_seconds")
      .eq("user_id", viewer.id)
      .eq("topic_id", topic.id)
      .maybeSingle(),
  ]);

  const allSections = (sections ?? []) as SectionRow[];
  const visibleSections = allSections.filter((s) => s.mode === activeMode);
  const references = ((refRows ?? []) as unknown as RefRow[]).filter((r) => r.clinical_references);
  const linkedIcd = Array.isArray(topic.linked_icd_entities) ? (topic.linked_icd_entities as LinkedIcd[]) : [];
  const category = (topic.content_categories as unknown as { slug: string; name: string } | null);
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link href="/app/knowledge" className="inline-flex min-h-11 items-center gap-1 hover:text-text">
          <ChevronLeft aria-hidden className="size-4" />
          Knowledge
        </Link>
        {category && (
          <>
            <span aria-hidden>/</span>
            <Link href={`/app/knowledge?category=${encodeURIComponent(category.slug)}`} className="hover:text-text">
              {category.name}
            </Link>
          </>
        )}
      </nav>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">
            {category?.name ?? "Psychiatry"} · Reviewed v{topic.current_version}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-[28px]">{topic.title}</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted">{topic.summary}</p>
        </div>
        <BookmarkButton
          kind="topic"
          refKey={topic.slug}
          label={topic.title.slice(0, 200)}
          initialSaved={Boolean(bookmarkRow)}
          revalidateTarget={`/app/knowledge/${topic.slug}`}
        />
      </div>

      <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
        <span className="text-muted">
          Study tracker: <strong>{studyRow?.completed ? "Completed" : "In progress"}</strong> ·{" "}
          {Math.round((studyRow?.time_spent_seconds ?? 0) / 60)} min logged
        </span>
        <form action={toggleTopicStudiedAction}>
          <input type="hidden" name="topicId" value={topic.id} />
          <input type="hidden" name="slug" value={topic.slug} />
          <input type="hidden" name="completed" value="true" />
          <input type="hidden" name="minutes" value="15" />
          <Button type="submit" variant="secondary" className="min-h-9 px-3 text-xs">
            {studyRow?.completed ? "Log +15m review" : "Mark studied (+15m)"}
          </Button>
        </form>
      </Card>

      <div role="tablist" aria-label="Reading mode" className="mb-6 inline-grid grid-cols-2 rounded-xl border border-border bg-surface p-1">
        {(["clinical", "academic"] as const).map((m) => {
          const active = activeMode === m;
          return (
            <Link
              key={m}
              role="tab"
              aria-selected={active}
              href={`/app/knowledge/${topic.slug}?mode=${m}`}
              className={`flex min-h-10 items-center justify-center rounded-lg px-4 text-sm font-medium capitalize transition-colors ${
                active ? "bg-accent text-on-accent" : "text-muted hover:text-text"
              }`}
            >
              {m} mode
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          {visibleSections.length === 0 ? (
            <Card>
              <p className="text-sm text-muted">
                No {activeMode} mode sections have been published for this topic yet. Switch mode above to view available sections.
              </p>
            </Card>
          ) : (
            visibleSections.map((s) => (
              <Card key={s.id}>
                <h2 className="text-base font-semibold">{s.title}</h2>
                <div className="mt-2 text-sm leading-relaxed whitespace-pre-line">{s.body_markdown}</div>
              </Card>
            ))
          )}

          <Card>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <BookMarked aria-hidden className="size-4 text-accent" />
              Sources &amp; references ({references.length})
            </h2>
            <ul className="mt-3 divide-y divide-border text-sm">
              {references.map((r) => {
                const ref = r.clinical_references!;
                const safeHref = ref.canonical_url && /^https?:\/\//i.test(ref.canonical_url) ? ref.canonical_url : null;
                return (
                  <li key={ref.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="font-medium">
                      {ref.title}
                      {ref.publication_year ? ` (${ref.publication_year})` : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {ref.publisher} · {ref.source_type.replace("_", " ")}
                      {ref.identifier ? ` · ${ref.identifier}` : ""}
                      {` · Licence: ${ref.licence}`}
                    </p>
                    {r.citation_note && <p className="mt-1 text-xs text-muted">{r.citation_note}</p>}
                    {safeHref && (
                      <a href={safeHref} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-accent-strong underline">
                        View source <ExternalLink aria-hidden className="size-3" />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>

        <aside className="grid content-start gap-4">
          <Card>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck aria-hidden className="size-4 text-accent" />
              Editorial governance
            </h2>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-2"><dt className="text-muted">Status</dt><dd className="font-medium capitalize">{topic.status}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Version</dt><dd className="font-medium">v{topic.current_version}</dd></div>
              {topic.published_at && <div className="flex justify-between gap-2"><dt className="text-muted">Published</dt><dd className="font-medium">{fmt.format(new Date(topic.published_at))}</dd></div>}
              {topic.next_review_at && <div className="flex justify-between gap-2"><dt className="text-muted">Next review</dt><dd className="font-medium">{fmt.format(new Date(topic.next_review_at))}</dd></div>}
            </dl>
            <p className="mt-3 border-t border-border pt-3 text-xs text-muted">
              Curated educational material only. Verify local protocols and patient-specific factors before clinical decisions.
            </p>
          </Card>

          {linkedIcd.length > 0 && (
            <Card>
              <h2 className="text-sm font-semibold">Linked WHO ICD-11 entities</h2>
              <ul className="mt-2 space-y-1.5 text-sm">
                {linkedIcd.map((icd, idx) => (
                  <li key={`${icd.key ?? icd.title}-${idx}`}>
                    {icd.key ? (
                      <Link href={`/app/icd/entity/${icd.key}`} className="flex items-center gap-2 rounded-lg py-1 hover:text-accent-strong">
                        {icd.code && <span className="font-mono text-xs font-semibold text-accent-strong">{icd.code}</span>}
                        <span>{icd.title}</span>
                      </Link>
                    ) : (
                      <span>{icd.code ? `${icd.code} · ` : ""}{icd.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
