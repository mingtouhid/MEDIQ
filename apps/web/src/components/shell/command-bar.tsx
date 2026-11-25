"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, CornerDownLeft } from "lucide-react";
import { primaryNav } from "@/config/navigation";
import { cn } from "@/lib/cn";

type Command = { id: string; label: string; hint: string; href: string };

const commands: Command[] = [
  ...primaryNav.map((n) => ({ id: n.key, label: n.label, hint: n.description, href: n.href })),
  { id: "notes", label: "My notes", hint: "Workspace", href: "/app/workspace/notes" },
  { id: "profile", label: "Profile settings", hint: "Settings", href: "/app/settings/profile" },
];

/**
 * Universal command bar (brief 17.1). M1 = navigation only.
 * Intent routing to ICD, drugs, topics and the case solver arrives with those modules;
 * it will call native search first and never sends every query to a model.
 */
export function CommandBar() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));
  }, [query]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setIndex(0);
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

  const go = (c: Command | undefined) => {
    if (!c) return;
    close();
    router.push(c.href);
  };

  return (
    <>
      {/* Phones: icon button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 md:hidden"
        aria-label="Search MEDIQ"
      >
        <Search aria-hidden className="size-5" />
      </button>
      {/* Tablet and up: search field */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-10 w-full max-w-xl items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 text-left text-sm text-muted hover:border-border-strong md:flex"
      >
        <Search aria-hidden className="size-4" />
        <span className="flex-1 truncate">Search or jump to a section…</span>
        <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium lg:inline">Ctrl K</kbd>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-0 sm:p-4 sm:pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
          <button aria-label="Close search" tabIndex={-1} className="absolute inset-0 bg-black/40" onClick={close} />
          <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-surface shadow-2xl sm:h-auto sm:max-h-[70vh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-border">
            <div className="pt-safe flex items-center gap-2 border-b border-border px-4">
              <Search aria-hidden className="size-5 text-muted" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") close();
                  if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
                  if (e.key === "Enter") go(results[index]);
                }}
                role="combobox"
                aria-expanded="true"
                aria-controls="command-results"
                aria-activedescendant={results[index] ? `cmd-${results[index].id}` : undefined}
                placeholder="Search sections, tools and settings"
                className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
              />
              <button onClick={close} className="min-h-11 rounded-lg px-3 text-sm text-muted hover:bg-surface-2">Cancel</button>
            </div>
            <ul id="command-results" role="listbox" className="flex-1 overflow-y-auto p-2">
              {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No matches. Clinical search arrives with the ICD and knowledge modules.</li>}
              {results.map((c, i) => (
                <li
                  key={c.id}
                  id={`cmd-${c.id}`}
                  role="option"
                  aria-selected={i === index}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => go(c)}
                  className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3", i === index && "bg-surface-2")}
                >
                  <span className="flex-1">
                    <span className="block text-sm font-medium">{c.label}</span>
                    <span className="block truncate text-xs text-muted">{c.hint}</span>
                  </span>
                  {i === index && <CornerDownLeft aria-hidden className="size-4 text-muted" />}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
