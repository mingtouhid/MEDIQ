import Link from "next/link";
import { Search, ChevronRight, AlertCircle } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import {
  searchIcd,
  ICD_SOURCE,
  IcdError,
  SUPPORTED_ICD_RELEASES,
  normalizeRelease,
  type IcdSearchHit,
} from "@/lib/icd/client";
import { IcdSourceNote } from "@/components/icd/source-note";
import { IcdTabs } from "@/components/icd/icd-tabs";

export const metadata = { title: "ICD-11" };

const examples = ["bipolar", "6A20", "catatonia", "delirium", "alcohol withdrawal", "obsessive-compulsive"];

export default async function IcdPage({ searchParams }: PageProps<"/app/icd">) {
  const { q, release: rawRelease } = await searchParams;
  const release = normalizeRelease(typeof rawRelease === "string" ? rawRelease : null);
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  let hits: IcdSearchHit[] = [];
  let error: string | null = null;
  if (query.length >= 2) {
    try {
      hits = await searchIcd(query, 25, release);
    } catch (e) {
      error = e instanceof IcdError ? e.message : "Search failed. Please try again.";
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={`WHO ICD-11 · release ${release}`}
        title="ICD-11"
        description="Search the WHO classification by term or code, inspect postcoordination and diagnostic criteria, and save verified coding sessions."
      />
      <IcdTabs />

      <form action="/app/icd" method="get" role="search" className="flex max-w-4xl flex-wrap gap-2">
        <label htmlFor="q" className="sr-only">Search ICD-11</label>
        <div className="relative min-w-60 flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            minLength={2}
            maxLength={100}
            autoComplete="off"
            placeholder="e.g. schizophrenia, 6A20, lithium toxicity"
            className="h-12 w-full rounded-xl border border-border-strong bg-surface pr-3 pl-9 text-[16px] focus:border-accent focus:outline-none sm:text-sm"
          />
        </div>
        <label htmlFor="release" className="sr-only">ICD-11 Release</label>
        <select
          id="release"
          name="release"
          defaultValue={release}
          className="h-12 rounded-xl border border-border-strong bg-surface px-3 text-sm focus:border-accent focus:outline-none"
        >
          {SUPPORTED_ICD_RELEASES.map((r) => (
            <option key={r} value={r}>Release {r}</option>
          ))}
        </select>
        <button className="h-12 rounded-xl bg-accent px-5 text-sm font-medium text-on-accent hover:bg-accent-strong">Search</button>
      </form>

      {!query && (
        <div className="mt-4 flex flex-wrap gap-2">
          {examples.map((e) => (
            <Link
              key={e}
              href={`/app/icd?q=${encodeURIComponent(e)}&release=${encodeURIComponent(release)}`}
              className="inline-flex min-h-11 items-center rounded-full border border-border px-3.5 text-sm hover:bg-surface-2"
            >
              {e}
            </Link>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-6 flex max-w-3xl items-start gap-2 rounded-xl bg-[var(--st-contradictory-bg)] p-4 text-sm text-[var(--st-contradictory)]">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />{error} The WHO service may be temporarily unavailable.
        </p>
      )}

      {query && !error && (
        <Card className="mt-6 max-w-5xl p-0 sm:p-0">
          <p className="border-b border-border px-5 py-3 text-sm text-muted">
            {hits.length ? `${hits.length} results for “${query}” (${release})` : `No results for “${query}” (${release})`}
          </p>
          <ul className="divide-y divide-border">
            {hits.map((h) => (
              <li key={h.uri}>
                {h.key ? (
                  <Link href={`/app/icd/entity/${h.key}?release=${encodeURIComponent(release)}`} className="flex min-h-14 items-center gap-4 px-5 py-3 hover:bg-surface-2">
                    <span className="w-20 shrink-0 font-mono text-sm font-semibold text-accent-strong">{h.code ?? "—"}</span>
                    <span className="flex-1 text-sm">{h.title}</span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
                  </Link>
                ) : (
                  <span className="flex min-h-14 items-center gap-4 px-5 py-3 text-sm">{h.title}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <div className="max-w-5xl"><IcdSourceNote release={release} source={ICD_SOURCE} /></div>
    </>
  );
}
