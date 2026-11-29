import Link from "next/link";
import { Bookmark, ArrowUpRight, Trash2 } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";
import { BOOKMARK_KINDS, bookmarkHref, bookmarkKindLabels, type BookmarkKind } from "@/lib/workspace/bookmarks";
import { removeBookmark } from "./actions";

export const metadata = { title: "Bookmarks" };

type BookmarkRow = {
  id: string;
  kind: BookmarkKind;
  ref: string;
  label: string;
  created_at: string;
};

export default async function BookmarksPage({ searchParams }: PageProps<"/app/workspace/bookmarks">) {
  const { kind } = await searchParams;
  const activeKind = typeof kind === "string" && (BOOKMARK_KINDS as readonly string[]).includes(kind) ? (kind as BookmarkKind) : null;

  const supabase = await createClient();
  let rows: BookmarkRow[] = [];
  let loadError = false;
  if (supabase) {
    let query = supabase
      .from("bookmarks")
      .select("id, kind, ref, label, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (activeKind) query = query.eq("kind", activeKind);
    const { data, error } = await query;
    rows = (data ?? []) as BookmarkRow[];
    loadError = Boolean(error);
  }
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <>
      <PageHeader
        eyebrow="My Workspace"
        title="Bookmarks"
        description="Saved ICD-11 entities, knowledge topics, drugs, pathways and tools. Private to you."
      />

      <nav aria-label="Filter bookmarks" className="mb-6 flex flex-wrap gap-2">
        <Link
          href="/app/workspace/bookmarks"
          aria-current={!activeKind ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${!activeKind ? "border-accent bg-accent-soft text-accent-strong" : "border-border hover:bg-surface-2"}`}
        >
          All
        </Link>
        {BOOKMARK_KINDS.map((k) => (
          <Link
            key={k}
            href={`/app/workspace/bookmarks?kind=${k}`}
            aria-current={activeKind === k ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium ${activeKind === k ? "border-accent bg-accent-soft text-accent-strong" : "border-border hover:bg-surface-2"}`}
          >
            {bookmarkKindLabels[k]}
          </Link>
        ))}
      </nav>

      {loadError && <p role="alert" className="mb-4 text-sm text-danger">Bookmarks could not be loaded. Please refresh.</p>}

      {rows.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-14 text-center">
          <Bookmark aria-hidden className="size-8 text-muted" />
          <p className="mt-3 text-sm font-medium">No bookmarks yet</p>
          <p className="mt-1 max-w-md text-sm text-muted">
            {supabase
              ? "Bookmark any ICD-11 diagnosis or topic to find it quickly here."
              : "Connect a Supabase project and sign in to save bookmarks."}
          </p>
          <Link href="/app/icd" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-strong">
            Browse ICD-11
          </Link>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((b) => {
            const href = bookmarkHref(b.kind, b.ref);
            return (
              <li key={b.id}>
                <Card className="flex h-full flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-accent-strong">
                        {bookmarkKindLabels[b.kind]}
                      </span>
                      <Link href={href} className="mt-2 flex items-start gap-1.5 text-[15px] font-semibold hover:text-accent-strong">
                        <span className="break-words">{b.label}</span>
                        <ArrowUpRight aria-hidden className="mt-1 size-4 shrink-0 text-muted" />
                      </Link>
                    </div>
                    <form action={removeBookmark}>
                      <input type="hidden" name="id" value={b.id} />
                      <button
                        type="submit"
                        aria-label={`Remove bookmark ${b.label}`}
                        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger"
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    </form>
                  </div>
                  <p className="text-xs text-muted">Saved {fmt.format(new Date(b.created_at))}</p>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
