"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, CornerDownLeft, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { filterStaticCommands, type SearchItem } from "@/lib/search/commands";

const sourceBadge: Record<SearchItem["source"], { label: string; tone: string }> = {
  section: { label: "Section", tone: "bg-surface-2 text-muted" },
  case: { label: "Case", tone: "bg-[var(--st-ai-bg)] text-[var(--st-ai)]" },
  pathway: { label: "Pathway", tone: "bg-[var(--st-confirmed-bg)] text-[var(--st-confirmed)]" },
  drug: { label: "Drug", tone: "bg-[var(--st-confirmed-bg)] text-[var(--st-confirmed)]" },
  tool: { label: "Tool", tone: "bg-surface-2 text-accent-strong" },
  note: { label: "Note", tone: "bg-accent-soft text-accent-strong" },
  bookmark: { label: "Bookmark", tone: "bg-accent-soft text-accent-strong" },
  knowledge: { label: "Knowledge", tone: "bg-[var(--st-confirmed-bg)] text-[var(--st-confirmed)]" },
  icd11: { label: "ICD-11", tone: "bg-[var(--st-source-bg)] text-[var(--st-source)]" },
};

/**
 * Universal search / command bar (Blueprint §36).
 * Runs native deterministic search across sections, workspace notes/bookmarks, and WHO ICD-11 first.
 */
export function CommandBar() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [localState, setLocalState] = useState<{
    query: string;
    results: SearchItem[];
  } | null>(null);
  const [icdState, setIcdState] = useState<{
    query: string;
    results: SearchItem[];
    available: boolean;
  } | null>(null);
  const [localLoadingQuery, setLocalLoadingQuery] = useState<string | null>(null);
  const [icdLoadingQuery, setIcdLoadingQuery] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const staticMatches = useMemo(() => filterStaticCommands(query), [query]);
  const trimmed = query.trim();
  const activeLocal = open && trimmed.length >= 2 && localState?.query === trimmed ? localState : null;
  const activeIcd = open && trimmed.length >= 2 && icdState?.query === trimmed ? icdState : null;
  const loading = open && trimmed.length >= 2 && (localLoadingQuery === trimmed || icdLoadingQuery === trimmed);
  const icdNotice = activeIcd && !activeIcd.available ? "WHO ICD-11 search is temporarily unavailable." : null;

  const results = useMemo(() => {
    if (trimmed.length < 2) return staticMatches;
    const localResults = activeLocal?.results ?? [];
    const icdResults = activeIcd?.results ?? [];
    const seen = new Set<string>();
    const combined: SearchItem[] = [];
    for (const item of [...staticMatches, ...localResults, ...icdResults]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    return combined;
  }, [trimmed, staticMatches, activeLocal, activeIcd]);

  const activeIndex = results.length === 0 ? 0 : Math.min(index, results.length - 1);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setIndex(0);
    setLocalState(null);
    setIcdState(null);
    setLocalLoadingQuery(null);
    setIcdLoadingQuery(null);
    returnFocusRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) {
      returnFocusRef.current = document.activeElement as HTMLElement | null;
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open || trimmed.length < 2) return;

    const controller = new AbortController();
    const q = trimmed;
    const encoded = encodeURIComponent(q);

    // Query local Supabase workspace & knowledge fast without waiting for the external WHO API.
    const localTimer = window.setTimeout(async () => {
      setLocalLoadingQuery(q);
      try {
        const res = await fetch(`/api/v1/search?q=${encoded}&scope=local`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setLocalState({ query: q, results: [] });
          return;
        }
        const json = (await res.json()) as {
          success: boolean;
          data?: { results: SearchItem[] };
        };
        if (json.success && json.data) {
          setLocalState({
            query: q,
            results: json.data.results.filter((r) => r.source !== "section" && r.source !== "icd11"),
          });
        }
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          setLocalState({ query: q, results: [] });
        }
      } finally {
        if (!controller.signal.aborted) {
          setLocalLoadingQuery((prev) => (prev === q ? null : prev));
        }
      }
    }, 140);

    // Slightly longer debounce for WHO ICD-11 so fast typing does not trigger intermediate upstream calls.
    const icdTimer = window.setTimeout(async () => {
      setIcdLoadingQuery(q);
      try {
        const res = await fetch(`/api/v1/search?q=${encoded}&scope=icd`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setIcdState({ query: q, results: [], available: true });
          return;
        }
        const json = (await res.json()) as {
          success: boolean;
          data?: { results: SearchItem[]; icdAvailable: boolean };
        };
        if (json.success && json.data) {
          setIcdState({
            query: q,
            results: json.data.results.filter((r) => r.source === "icd11"),
            available: json.data.icdAvailable,
          });
        }
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          setIcdState({ query: q, results: [], available: false });
        }
      } finally {
        if (!controller.signal.aborted) {
          setIcdLoadingQuery((prev) => (prev === q ? null : prev));
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(localTimer);
      window.clearTimeout(icdTimer);
      controller.abort();
    };
  }, [open, trimmed]);

  const go = (c: SearchItem | undefined) => {
    if (!c) return;
    close();
    router.push(c.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 md:hidden"
        aria-label="Search MEDIQ"
      >
        <Search aria-hidden className="size-5" />
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-10 w-full max-w-xl items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 text-left text-sm text-muted hover:border-border-strong md:flex"
      >
        <Search aria-hidden className="size-4" />
        <span className="flex-1 truncate">Search sections, notes, bookmarks or ICD-11…</span>
        <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium lg:inline">Ctrl K</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-0 sm:p-4 sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
          <button aria-label="Close search" tabIndex={-1} className="absolute inset-0 bg-black/40" onClick={close} />
          <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-surface shadow-2xl sm:h-auto sm:max-h-[70vh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-border">
            <div className="pt-safe flex items-center gap-2 border-b border-border px-4">
              {loading ? <Loader2 aria-hidden className="size-5 animate-spin text-accent" /> : <Search aria-hidden className="size-5 text-muted" />}
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                  if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0))); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
                  if (e.key === "Enter") go(results[activeIndex]);
                }}
                role="combobox"
                aria-expanded="true"
                aria-controls="command-results"
                aria-activedescendant={results[activeIndex] ? `cmd-${results[activeIndex].id}` : undefined}
                placeholder="Search ICD-11, notes, bookmarks or jump to a section"
                className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
              />
              <button type="button" onClick={close} className="min-h-11 rounded-lg px-3 text-sm text-muted hover:bg-surface-2">Cancel</button>
            </div>
            {icdNotice && <p className="border-b border-border bg-surface-2 px-4 py-2 text-xs text-muted">{icdNotice}</p>}
            <ul id="command-results" role="listbox" className="flex-1 overflow-y-auto p-2">
              {results.length === 0 && !loading && (
                <li className="px-3 py-6 text-center text-sm text-muted">
                  No matches found. Try another term or open ICD-11 directly.
                </li>
              )}
              {results.map((c, i) => {
                const badge = sourceBadge[c.source];
                return (
                  <li
                    key={c.id}
                    id={`cmd-${c.id}`}
                    role="option"
                    aria-selected={i === activeIndex}
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => go(c)}
                    className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5", i === activeIndex && "bg-surface-2")}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{c.label}</span>
                      <span className="block truncate text-xs text-muted">{c.hint}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${badge.tone}`}>{badge.label}</span>
                    {i === activeIndex && <CornerDownLeft aria-hidden className="size-4 shrink-0 text-muted" />}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
