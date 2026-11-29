import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, CornerLeftUp, Ban, ListChecks, Info } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { getIcdEntity, IcdError, isValidKey, type IcdLink } from "@/lib/icd/client";
import { IcdSourceNote } from "@/components/icd/source-note";
import { BookmarkButton } from "@/components/workspace/bookmark-button";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/app/icd/entity/[...key]">) {
  const { key } = await params;
  return { title: `ICD-11 ${key.join("/")}` };
}

function LinkRow({ l }: { l: IcdLink }) {
  const inner = (
    <>
      {l.code && <span className="w-16 shrink-0 font-mono text-xs font-semibold text-accent-strong">{l.code}</span>}
      <span className="flex-1">{l.title}</span>
    </>
  );
  return l.key
    ? <Link href={`/app/icd/entity/${l.key}`} className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2">{inner}<ChevronRight aria-hidden className="size-4 text-muted" /></Link>
    : <span className="flex min-h-11 items-center gap-3 px-2 py-1.5 text-sm">{inner}</span>;
}

export default async function IcdEntityPage({ params }: PageProps<"/app/icd/entity/[...key]">) {
  const { key } = await params;
  const k = key.join("/");
  if (!isValidKey(k)) notFound();

  let entity;
  try {
    entity = await getIcdEntity(k);
  } catch (e) {
    if (e instanceof IcdError && e.code === "not_found") notFound();
    return (
      <Card className="max-w-3xl">
        <p role="alert" className="text-sm">The WHO ICD service could not be reached. Please try again shortly.</p>
        <Link href="/app/icd" className="mt-3 inline-block text-sm underline">Back to ICD-11 search</Link>
      </Card>
    );
  }

  const viewer = await getViewer();
  const supabase = await createClient();
  let bookmarked = false;
  if (supabase && viewer?.mode === "signed-in") {
    const { data } = await supabase
      .from("bookmarks")
      .select("id")
      .eq("owner_id", viewer.id)
      .eq("kind", "icd_entity")
      .eq("ref", entity.key)
      .maybeSingle();
    bookmarked = Boolean(data);
  }
  const bookmarkLabel = (entity.code ? `${entity.code} ${entity.title}` : entity.title).slice(0, 200);

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link href="/app/icd" className="inline-flex min-h-11 items-center gap-1 hover:text-text"><ChevronLeft aria-hidden className="size-4" />ICD-11</Link>
        {entity.parents[0] && (
          <>
            <span aria-hidden>/</span>
            {entity.parents[0].key
              ? <Link href={`/app/icd/entity/${entity.parents[0].key}`} className="hover:text-text">{entity.parents[0].code ? `${entity.parents[0].code} ` : ""}{entity.parents[0].title}</Link>
              : <span>{entity.parents[0].title}</span>}
          </>
        )}
      </nav>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">WHO ICD-11 · {entity.classKind ?? "entity"}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-[28px]">
            {entity.code && <span className="mr-3 font-mono text-accent-strong">{entity.code}</span>}{entity.title}
          </h1>
          <p className="mt-2 text-xs text-muted">Code shown is a suggestion for clinician verification. WHO URI: <span className="break-all">{entity.uri}</span></p>
        </div>
        <BookmarkButton
          kind="icd_entity"
          refKey={entity.key}
          label={bookmarkLabel}
          initialSaved={bookmarked}
          disabled={viewer?.mode !== "signed-in"}
          revalidateTarget={`/app/icd/entity/${entity.key}`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-4">
          <Card>
            <h2 className="text-base font-semibold">Description</h2>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{entity.definition ?? "WHO provides no description for this entity."}</p>
          </Card>
          {entity.codingNote && (
            <Card>
              <h2 className="flex items-center gap-2 text-base font-semibold"><Info aria-hidden className="size-4 text-accent" />Coding note</h2>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{entity.codingNote}</p>
            </Card>
          )}
          {entity.inclusions.length > 0 && (
            <Card>
              <h2 className="flex items-center gap-2 text-base font-semibold"><ListChecks aria-hidden className="size-4 text-accent" />Inclusions</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{entity.inclusions.map((i) => <li key={i}>{i}</li>)}</ul>
            </Card>
          )}
          {entity.exclusions.length > 0 && (
            <Card>
              <h2 className="flex items-center gap-2 text-base font-semibold"><Ban aria-hidden className="size-4 text-danger" />Exclusions</h2>
              <div className="mt-2 -mx-2">{entity.exclusions.map((x) => <LinkRow key={x.uri + x.title} l={x} />)}</div>
            </Card>
          )}
        </div>
        <div className="grid content-start gap-4">
          {entity.parents.length > 0 && (
            <Card>
              <h2 className="flex items-center gap-2 text-base font-semibold"><CornerLeftUp aria-hidden className="size-4 text-accent" />Parent</h2>
              <div className="mt-2 -mx-2">{entity.parents.map((p) => <LinkRow key={p.uri} l={p} />)}</div>
            </Card>
          )}
          {entity.children.length > 0 && (
            <Card>
              <h2 className="text-base font-semibold">Subcategories ({entity.children.length})</h2>
              <div className="mt-2 -mx-2">{entity.children.map((c) => <LinkRow key={c.uri} l={c} />)}</div>
            </Card>
          )}
        </div>
      </div>
      <IcdSourceNote release={entity.release} source={entity.source} retrievedAt={entity.retrievedAt} browserUrl={entity.browserUrl} />
    </>
  );
}
