import Link from "next/link";
import { BookOpen, Search, ArrowRight, FileCheck2 } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PSYCHIATRY_CATEGORIES, type CategoryItem } from "@/lib/knowledge/taxonomy";

export const metadata = { title: "Knowledge" };

type TopicSummary = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  current_version: number;
  published_at: string | null;
  next_review_at: string | null;
  content_categories: { slug: string; name: string } | null;
};

export default async function KnowledgePage({ searchParams }: PageProps<"/app/knowledge">) {
  const { q, category } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const activeCategory = typeof category === "string" ? category.trim() : "";

  const viewer = await getViewer();
  const supabase = await createClient();
  const isEditor = viewer?.mode === "signed-in" && viewer.roles.includes("faculty_editor");

  let categories: CategoryItem[] = PSYCHIATRY_CATEGORIES;
  let topics: TopicSummary[] = [];

  if (supabase && viewer?.mode === "signed-in") {
    const catSelect = activeCategory ? "content_categories!inner(slug, name)" : "content_categories(slug, name)";
    let req = supabase
      .from("topics")
      .select(`id, slug, title, summary, current_version, published_at, next_review_at, ${catSelect}`)
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(50);

    if (activeCategory) req = req.eq("content_categories.slug", activeCategory);
    if (query.length >= 2) req = req.textSearch("search_vector", query, { type: "websearch", config: "english" });

    const [{ data: catRows }, { data: topicRows }] = await Promise.all([
      supabase.from("content_categories").select("id, slug, name").order("sort_order", { ascending: true }),
      req,
    ]);
    if (catRows && catRows.length > 0) categories = catRows;
    topics = (topicRows ?? []) as unknown as TopicSummary[];
  }

  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <>
      <PageHeader
        eyebrow="Psychiatry library"
        title="Knowledge"
        description="Clinician-reviewed psychiatry topics with clinical and academic modes, explicit citations and review dates."
        actions={
          isEditor ? (
            <Link
              href="/admin/content"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium hover:bg-surface-2"
            >
              <FileCheck2 aria-hidden className="size-4 text-accent" />
              Editorial studio
            </Link>
          ) : undefined
        }
      />

      <form action="/app/knowledge" method="get" role="search" className="flex max-w-3xl gap-2">
        {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
        <label htmlFor="knowledge-q" className="sr-only">Search Psychiatry knowledge</label>
        <div className="relative flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            id="knowledge-q"
            name="q"
            type="search"
            defaultValue={query}
            maxLength={100}
            placeholder="Search published topics (e.g. psychosis, catatonia, lithium)"
            className="h-12 w-full rounded-xl border border-border-strong bg-surface pr-3 pl-9 text-[16px] focus:border-accent focus:outline-none sm:text-sm"
          />
        </div>
        <button className="h-12 rounded-xl bg-accent px-5 text-sm font-medium text-on-accent hover:bg-accent-strong">Search</button>
      </form>

      <div className="mt-6 grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside aria-label="Psychiatry taxonomy">
          <Card className="p-3 sm:p-4">
            <h2 className="px-2 text-xs font-semibold tracking-wide text-muted uppercase">24 Psychiatry areas</h2>
            <ul className="mt-2 max-h-[60vh] space-y-0.5 overflow-y-auto pr-1 text-sm">
              <li>
                <Link
                  href={query ? `/app/knowledge?q=${encodeURIComponent(query)}` : "/app/knowledge"}
                  aria-current={!activeCategory ? "page" : undefined}
                  className={`flex min-h-10 items-center rounded-lg px-2.5 py-1.5 font-medium ${!activeCategory ? "bg-accent-soft text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                >
                  All categories
                </Link>
              </li>
              {categories.map((c) => {
                const active = activeCategory === c.slug;
                const href = query
                  ? `/app/knowledge?category=${encodeURIComponent(c.slug)}&q=${encodeURIComponent(query)}`
                  : `/app/knowledge?category=${encodeURIComponent(c.slug)}`;
                return (
                  <li key={c.slug}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-10 items-center rounded-lg px-2.5 py-1.5 ${active ? "bg-accent-soft font-medium text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                    >
                      {c.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </aside>

        <div>
          {topics.length === 0 ? (
            <Card className="flex flex-col items-start gap-3 py-10">
              <BookOpen aria-hidden className="size-8 text-accent" />
              <h2 className="text-base font-semibold">
                {viewer?.mode === "signed-in" ? "No published topics match this view yet" : "Sign in to read reviewed topics"}
              </h2>
              <p className="max-w-2xl text-sm text-muted">
                {viewer?.mode === "signed-in"
                  ? "MEDIQ publishes clinical topics only after a faculty editor attaches cited references and completes peer review. Select another category or check back as topics are approved."
                  : "All 24 Psychiatry taxonomy categories are configured. Published articles with references and review dates load from Supabase once signed in."}
              </p>
              {isEditor && (
                <Link
                  href="/admin/content"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-strong"
                >
                  Author or review topics
                </Link>
              )}
            </Card>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {topics.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/app/knowledge/${t.slug}`}
                    className="group flex h-full flex-col rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-border-strong"
                  >
                    <span className="inline-block w-fit rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent-strong">
                      {t.content_categories?.name ?? "Psychiatry"}
                    </span>
                    <h2 className="mt-3 text-base font-semibold group-hover:text-accent-strong">{t.title}</h2>
                    <p className="mt-1.5 flex-1 text-sm text-muted">{t.summary}</p>
                    <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                      <span>
                        v{t.current_version}
                        {t.next_review_at ? ` · Review due ${fmt.format(new Date(t.next_review_at))}` : ""}
                      </span>
                      <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
