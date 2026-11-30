import Link from "next/link";
import { ArrowRight, Pill, Search, ShieldAlert } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { DrugTabs } from "@/components/drugs/drug-tabs";
import { buttonClass } from "@/components/ui/button";
import { getViewer } from "@/lib/auth";
import { DRUG_CATEGORIES, DRUG_CATEGORY_LABELS } from "@/lib/drugs/categories";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Drugs · Psychiatry pharmacology" };

type DrugSummaryRow = {
  id: string;
  slug: string;
  generic_name: string;
  brand_names: string[];
  category: string;
  drug_class: string;
  qt_risk: string;
  serotonergic_risk: string;
  anticholinergic_burden: number;
  next_review_at: string | null;
};

export default async function DrugsPage({ searchParams }: PageProps<"/app/drugs">) {
  const { q, category } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const activeCategory = typeof category === "string" ? category.trim() : "";

  const viewer = await getViewer();
  const supabase = await createClient();
  let drugs: DrugSummaryRow[] = [];

  if (supabase && viewer?.mode === "signed-in") {
    let req = supabase
      .from("drugs")
      .select("id, slug, generic_name, brand_names, category, drug_class, qt_risk, serotonergic_risk, anticholinergic_burden, next_review_at")
      .eq("status", "published")
      .order("generic_name", { ascending: true })
      .limit(100);

    if (activeCategory) req = req.eq("category", activeCategory);
    if (query.length >= 2) req = req.textSearch("search_vector", query, { type: "websearch", config: "english" });

    const { data } = await req;
    drugs = (data ?? []) as DrugSummaryRow[];
  }

  return (
    <>
      <PageHeader
        eyebrow="Psychiatry Pharmacology"
        title="Drug reference &amp; monographs"
        description="Sourced psychiatric drug monographs across all 10 drug categories with dosing bounds, QT/serotonergic flags and rule-based safety checks."
        actions={
          <Link href="/app/drugs/checker" className={buttonClass("primary")}>
            <ShieldAlert aria-hidden className="size-4" />
            Open interaction checker
          </Link>
        }
      />
      <DrugTabs />

      <form action="/app/drugs" method="get" role="search" className="flex max-w-3xl gap-2">
        {activeCategory && <input type="hidden" name="category" value={activeCategory} />}
        <label htmlFor="drugs-q" className="sr-only">Search Psychiatry drugs</label>
        <div className="relative flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            id="drugs-q"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search generic, class or mechanism (e.g. lithium, clozapine, SSRI)"
            className="h-12 w-full rounded-xl border border-border-strong bg-surface pr-3 pl-9 text-[16px] focus:border-accent focus:outline-none sm:text-sm"
          />
        </div>
        <button className="h-12 rounded-xl bg-accent px-5 text-sm font-medium text-on-accent hover:bg-accent-strong">
          Search
        </button>
      </form>

      <div className="mt-6 grid gap-6 lg:grid-cols-[270px_minmax(0,1fr)]">
        <aside aria-label="Pharmacology categories">
          <Card className="p-3 sm:p-4">
            <h2 className="px-2 text-xs font-semibold tracking-wide text-muted uppercase">10 Psychiatry drug classes</h2>
            <ul className="mt-2 space-y-0.5 text-sm">
              <li>
                <Link
                  href={query ? `/app/drugs?q=${encodeURIComponent(query)}` : "/app/drugs"}
                  className={`flex min-h-10 items-center rounded-lg px-2.5 py-1.5 font-medium ${!activeCategory ? "bg-accent-soft text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                >
                  All categories
                </Link>
              </li>
              {DRUG_CATEGORIES.map((c) => {
                const active = activeCategory === c.value;
                const href = query
                  ? `/app/drugs?category=${encodeURIComponent(c.value)}&q=${encodeURIComponent(query)}`
                  : `/app/drugs?category=${encodeURIComponent(c.value)}`;
                return (
                  <li key={c.value}>
                    <Link
                      href={href}
                      className={`flex min-h-10 items-center rounded-lg px-2.5 py-1.5 ${active ? "bg-accent-soft font-medium text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                    >
                      {c.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </aside>

        <div>
          {drugs.length === 0 ? (
            <Card className="flex flex-col items-start gap-3 py-10">
              <Pill aria-hidden className="size-8 text-accent" />
              <h2 className="text-base font-semibold">
                {viewer?.mode === "signed-in" ? "No monographs match this filter" : "Sign in to view sourced monographs"}
              </h2>
              <p className="text-sm text-muted">
                All 10 Psychiatry pharmacology categories and curated interaction rules are backed by Supabase once signed in.
              </p>
            </Card>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {drugs.map((d) => (
                <li key={d.id}>
                  <Link
                    href={`/app/drugs/${d.slug}`}
                    className="group flex h-full flex-col rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-border-strong"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong">
                        {DRUG_CATEGORY_LABELS[d.category] ?? d.category}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {(d.qt_risk === "known" || d.qt_risk === "moderate") && (
                          <span className="rounded-full bg-[var(--st-contradictory-bg)] px-2 py-0.5 font-medium text-[var(--st-contradictory)]">
                            QTc {d.qt_risk}
                          </span>
                        )}
                        {d.serotonergic_risk === "high" && (
                          <span className="rounded-full bg-[var(--st-unknown-bg)] px-2 py-0.5 font-medium text-[var(--st-unknown)]">
                            Serotonergic
                          </span>
                        )}
                        {d.anticholinergic_burden >= 2 && (
                          <span className="rounded-full bg-surface-2 px-2 py-0.5 font-medium text-muted">
                            ACB {d.anticholinergic_burden}
                          </span>
                        )}
                      </div>
                    </div>

                    <h2 className="mt-3 text-base font-semibold group-hover:text-accent-strong">{d.generic_name}</h2>
                    <p className="mt-0.5 text-xs text-muted">{d.drug_class}</p>
                    {d.brand_names.length > 0 && (
                      <p className="mt-1.5 text-xs text-muted">Examples: {d.brand_names.join(", ")}</p>
                    )}
                    <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                      <span>{d.next_review_at ? "Monograph & doses" : "Draft"}</span>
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
