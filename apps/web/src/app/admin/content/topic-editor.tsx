"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";
import { CLINICAL_SECTION_KEYS, ACADEMIC_SECTION_KEYS, type CategoryItem } from "@/lib/knowledge/taxonomy";
import {
  attachTopicReference,
  createTopicDraft,
  reopenTopicForRevision,
  reviewTopicDecision,
  saveTopicIcdLinks,
  saveTopicSection,
  submitTopicForReview,
  type EditorialActionState,
} from "./actions";

export type EditorialSection = {
  mode: "clinical" | "academic";
  section_key: string;
  title: string;
  body_markdown: string;
  sort_order: number;
};

export type EditorialReference = {
  title: string;
  publisher: string;
  source_type: string;
  publication_year: number | null;
  identifier: string | null;
  canonical_url: string | null;
  licence: string;
  citation_note: string | null;
  section_key: string | null;
};

export function NewTopicForm({ categories }: { categories: CategoryItem[] }) {
  const [state, action, pending] = useActionState<EditorialActionState, FormData>(createTopicDraft, {});
  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="topic-cat" className="mb-1 block text-xs font-medium text-muted">Category</label>
        <select id="topic-cat" name="categoryId" className={inputClass} required>
          {categories.map((c) => (
            <option key={c.id ?? c.slug} value={c.id ?? ""}>{c.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="topic-title" className="mb-1 block text-xs font-medium text-muted">Title</label>
        <input id="topic-title" name="title" maxLength={160} placeholder="e.g. Catatonia" className={inputClass} required />
      </div>
      <div>
        <label htmlFor="topic-slug" className="mb-1 block text-xs font-medium text-muted">URL slug</label>
        <input id="topic-slug" name="slug" maxLength={100} placeholder="e.g. catatonia" className={inputClass} required />
      </div>
      <div>
        <label htmlFor="topic-summary" className="mb-1 block text-xs font-medium text-muted">Summary</label>
        <textarea id="topic-summary" name="summary" rows={3} maxLength={600} className={`${inputClass} min-h-24 py-2`} required />
      </div>
      {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-xs text-accent-strong">{state.ok}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create draft"}</Button>
    </form>
  );
}

export type EditorialTopic = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  status: string;
  current_version: number;
  categoryName: string;
  isOwnDraft: boolean;
  clinicalCount: number;
  academicCount: number;
  referenceCount: number;
  sections: EditorialSection[];
  references: EditorialReference[];
  linkedIcd: { key?: string; code?: string; title: string }[];
  reviews: { version: number; from_status: string; to_status: string; note: string | null; created_at: string }[];
};

export function TopicEditorialCard({
  topic,
  canEdit,
  canApprove,
}: {
  topic: EditorialTopic;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [sectionMode, setSectionMode] = useState<"clinical" | "academic">("clinical");
  const [secState, secAction, secPending] = useActionState<EditorialActionState, FormData>(saveTopicSection, {});
  const [refState, refAction, refPending] = useActionState<EditorialActionState, FormData>(attachTopicReference, {});
  const [icdState, icdAction, icdPending] = useActionState<EditorialActionState, FormData>(saveTopicIcdLinks, {});
  const [subState, subAction, subPending] = useActionState<EditorialActionState, FormData>(submitTopicForReview, {});
  const [revState, revAction, revPending] = useActionState<EditorialActionState, FormData>(reviewTopicDecision, {});
  const [reopenState, reopenAction, reopenPending] = useActionState<EditorialActionState, FormData>(reopenTopicForRevision, {});

  const editable = canEdit && (topic.status === "draft" || topic.status === "submitted");
  const sectionChoices = sectionMode === "clinical" ? CLINICAL_SECTION_KEYS : ACADEMIC_SECTION_KEYS;
  const defaultIcdText = topic.linkedIcd
    .map((e) => [e.key ?? "", e.code ?? "", e.title].filter(Boolean).join(" | "))
    .join("\n");

  const clinicalSections = topic.sections.filter((s) => s.mode === "clinical");
  const academicSections = topic.sections.filter((s) => s.mode === "academic");

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong capitalize">{topic.status}</span>
            <span className="text-muted">{topic.categoryName} · v{topic.current_version}</span>
            {topic.isOwnDraft && (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">Authored by you</span>
            )}
          </div>
          <h3 className="mt-2 text-base font-semibold">{topic.title}</h3>
          <p className="mt-1 text-sm text-muted">{topic.summary}</p>
          <p className="mt-2 text-xs text-muted">
            Clinical sections: {topic.clinicalCount} · Academic sections: {topic.academicCount} · References: {topic.referenceCount} · Linked ICD-11: {topic.linkedIcd.length}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {topic.status === "published" && (
            <Link href={`/app/knowledge/${topic.slug}`} className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs font-medium hover:bg-surface-2">
              View live
            </Link>
          )}
          <Button type="button" variant="secondary" onClick={() => setExpanded((v) => !v)}>
            {expanded ? <ChevronUp aria-hidden className="size-4" /> : <ChevronDown aria-hidden className="size-4" />}
            Manage
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="mt-5 space-y-6 border-t border-border pt-5">
          {/* Submission Content & Citation Review */}
          <div className="space-y-4 rounded-xl border border-border bg-surface-2/40 p-4">
            <h4 className="text-sm font-semibold">Submission Content &amp; Citation Preview</h4>
            {topic.sections.length === 0 ? (
              <p className="text-xs text-muted">No sections authored yet.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-muted uppercase">Clinical mode ({clinicalSections.length})</p>
                  <div className="mt-2 space-y-2">
                    {clinicalSections.map((s) => (
                      <div key={`c-${s.section_key}`} className="rounded-lg border border-border bg-surface p-3 text-xs">
                        <p className="font-semibold">
                          {s.title} <span className="font-mono text-[11px] text-muted">({s.section_key})</span>
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-muted">{s.body_markdown}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted uppercase">Academic mode ({academicSections.length})</p>
                  <div className="mt-2 space-y-2">
                    {academicSections.length === 0 ? (
                      <p className="text-xs text-muted">No academic sections added.</p>
                    ) : (
                      academicSections.map((s) => (
                        <div key={`a-${s.section_key}`} className="rounded-lg border border-border bg-surface p-3 text-xs">
                          <p className="font-semibold">
                            {s.title} <span className="font-mono text-[11px] text-muted">({s.section_key})</span>
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-muted">{s.body_markdown}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-muted uppercase">Attached references ({topic.references.length})</p>
              {topic.references.length === 0 ? (
                <p className="mt-1 text-xs text-muted">No references attached yet.</p>
              ) : (
                <ul className="mt-1.5 space-y-1 text-xs">
                  {topic.references.map((ref, idx) => (
                    <li key={idx} className="rounded-lg border border-border bg-surface px-3 py-2">
                      <strong>{ref.title}</strong> · {ref.publisher}
                      {ref.publication_year ? ` (${ref.publication_year})` : ""} · <em>{ref.licence}</em>
                      {ref.identifier ? ` · ${ref.identifier}` : ""}
                      {ref.citation_note ? ` — ${ref.citation_note}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {editable && (
            <div className="grid gap-6 xl:grid-cols-2">
              <form action={secAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="topicId" value={topic.id} />
                <h4 className="text-sm font-semibold">Add or update section</h4>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`topic-mode-${topic.id}`} className="mb-1 block text-xs text-muted">Mode</label>
                    <select
                      id={`topic-mode-${topic.id}`}
                      name="mode"
                      value={sectionMode}
                      onChange={(e) => setSectionMode(e.target.value as "clinical" | "academic")}
                      className={inputClass}
                    >
                      <option value="clinical">Clinical</option>
                      <option value="academic">Academic</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`topic-sec-key-${topic.id}`} className="mb-1 block text-xs text-muted">Section key</label>
                    <select id={`topic-sec-key-${topic.id}`} name="sectionKey" className={inputClass}>
                      {sectionChoices.map((s) => (
                        <option key={s.key} value={s.key}>{s.title}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-[1fr_90px]">
                  <input
                    name="title"
                    aria-label="Section heading"
                    placeholder="Section heading"
                    maxLength={120}
                    className={inputClass}
                    required
                  />
                  <input name="sortOrder" type="number" min={0} max={100} defaultValue={1} aria-label="Sort order" className={inputClass} />
                </div>
                <textarea
                  name="bodyMarkdown"
                  aria-label="Section markdown content"
                  rows={4}
                  placeholder="Author curated, verifiable content…"
                  className={`${inputClass} min-h-28 py-2`}
                  required
                />
                {secState.error && <p role="alert" className="text-xs text-danger">{secState.error}</p>}
                {secState.ok && <p role="status" className="text-xs text-accent-strong">{secState.ok}</p>}
                <Button type="submit" disabled={secPending}>{secPending ? "Saving…" : "Save section"}</Button>
              </form>

              <form action={refAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="topicId" value={topic.id} />
                <h4 className="text-sm font-semibold">Attach verified reference</h4>
                <input
                  name="title"
                  aria-label="Reference source title"
                  placeholder="Source title (guideline, textbook, paper)"
                  className={inputClass}
                  required
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    name="publisher"
                    aria-label="Reference publisher"
                    placeholder="Publisher / society"
                    className={inputClass}
                    required
                  />
                  <select name="sourceType" aria-label="Reference source type" className={inputClass}>
                    <option value="guideline">Guideline</option>
                    <option value="official_classification">Official classification</option>
                    <option value="review">Systematic review</option>
                    <option value="textbook">Textbook</option>
                    <option value="primary_study">Primary study</option>
                    <option value="monograph">Monograph</option>
                  </select>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    name="publicationYear"
                    aria-label="Publication year"
                    type="number"
                    min={1900}
                    max={2100}
                    placeholder="Year"
                    className={inputClass}
                  />
                  <input name="identifier" aria-label="DOI, ISBN, or URI" placeholder="DOI / ISBN / URI" className={inputClass} />
                </div>
                <input name="canonicalUrl" aria-label="Canonical URL" placeholder="https://… (optional)" className={inputClass} />
                <input
                  name="licence"
                  aria-label="Licence or permission basis"
                  defaultValue="Verify publisher terms"
                  placeholder="Licence / permission basis"
                  className={inputClass}
                  required
                />
                <input name="citationNote" aria-label="Section or page citation note" placeholder="Section / page note (optional)" className={inputClass} />
                {refState.error && <p role="alert" className="text-xs text-danger">{refState.error}</p>}
                {refState.ok && <p role="status" className="text-xs text-accent-strong">{refState.ok}</p>}
                <Button type="submit" disabled={refPending}>{refPending ? "Attaching…" : "Attach reference"}</Button>
              </form>

              <form action={icdAction} className="space-y-3 rounded-xl border border-border p-4 xl:col-span-2">
                <input type="hidden" name="topicId" value={topic.id} />
                <h4 className="text-sm font-semibold">Linked WHO ICD-11 entities</h4>
                <p className="text-xs text-muted">One per line: <code className="text-[11px]">entityKey | code | title</code> (e.g. <code className="text-[11px]">1683919430 | 6A20 | Schizophrenia</code>).</p>
                <textarea
                  name="rawLinks"
                  aria-label="Linked WHO ICD-11 entities"
                  rows={3}
                  defaultValue={defaultIcdText}
                  className={`${inputClass} min-h-20 py-2 font-mono text-xs`}
                />
                {icdState.error && <p role="alert" className="text-xs text-danger">{icdState.error}</p>}
                {icdState.ok && <p role="status" className="text-xs text-accent-strong">{icdState.ok}</p>}
                <Button type="submit" variant="secondary" disabled={icdPending}>{icdPending ? "Saving…" : "Save ICD-11 links"}</Button>
              </form>
            </div>
          )}

          {canApprove && topic.status === "submitted" && topic.isOwnDraft && (
            <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-[var(--st-unknown-bg)]/45 p-3 text-xs text-[var(--st-unknown)]">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
              <p>
                Independent peer review recommended (CLINICAL_GOVERNANCE.md): you authored this draft, so have a second{" "}
                <code className="font-mono">faculty_editor</code> verify sections and citations before publication.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {canEdit && topic.status === "draft" && (
              <form action={subAction} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="topicId" value={topic.id} />
                <Button type="submit" disabled={subPending}>{subPending ? "Submitting…" : "Submit for review"}</Button>
                {subState.error && <span role="alert" className="text-xs text-danger">{subState.error}</span>}
                {subState.ok && <span role="status" className="text-xs text-accent-strong">{subState.ok}</span>}
              </form>
            )}

            {canApprove && topic.status === "submitted" && (
              <>
                <form action={revAction}>
                  <input type="hidden" name="topicId" value={topic.id} />
                  <input type="hidden" name="decision" value="published" />
                  <Button type="submit" disabled={revPending}>Approve &amp; publish</Button>
                </form>
                <form action={revAction}>
                  <input type="hidden" name="topicId" value={topic.id} />
                  <input type="hidden" name="decision" value="draft" />
                  <Button type="submit" variant="secondary" disabled={revPending}>Return to draft</Button>
                </form>
              </>
            )}

            {canEdit && ["published", "approved", "archived"].includes(topic.status) && (
              <form action={reopenAction}>
                <input type="hidden" name="topicId" value={topic.id} />
                <Button type="submit" variant="secondary" disabled={reopenPending}>
                  {reopenPending ? "Reopening…" : `Start draft v${topic.current_version + 1}`}
                </Button>
              </form>
            )}

            {canApprove && topic.status === "published" && (
              <form action={revAction}>
                <input type="hidden" name="topicId" value={topic.id} />
                <input type="hidden" name="decision" value="archived" />
                <Button type="submit" variant="secondary" disabled={revPending}>Archive</Button>
              </form>
            )}
            {revState.error && <span role="alert" className="text-xs text-danger">{revState.error}</span>}
            {revState.ok && <span role="status" className="text-xs text-accent-strong">{revState.ok}</span>}
            {reopenState.error && <span role="alert" className="text-xs text-danger">{reopenState.error}</span>}
            {reopenState.ok && <span role="status" className="text-xs text-accent-strong">{reopenState.ok}</span>}
          </div>

          {topic.reviews.length > 0 && (
            <div className="border-t border-border pt-4">
              <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">Editorial history</h4>
              <ul className="mt-2 space-y-1 text-xs text-muted">
                {topic.reviews.slice(0, 5).map((r, i) => (
                  <li key={`${r.created_at}-${i}`}>
                    v{r.version}: {r.from_status} → {r.to_status}
                    {r.note ? ` (${r.note})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
