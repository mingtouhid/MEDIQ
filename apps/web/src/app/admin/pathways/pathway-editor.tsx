"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import {
  reopenPathwayAction,
  reviewPathwayAction,
  submitPathwayAction,
  updatePathwayDetailsAction,
  updatePathwayDraftAction,
  type PathwayAdminState,
} from "./actions";

export type AdminPathway = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  severity_tier: string;
  status: string;
  current_version: number;
  review_interval_months: number;
  entry_criteria: string[];
  initial_assessment: string[];
  monitoring: string[];
  escalation_criteria: string[];
  red_flags: Array<{ trigger: string; action: string }>;
  decision_branches: Array<{ step: string; options: string[] }>;
  investigations: Array<{ name: string; urgency: string; rationale: string }>;
  management_options: Array<{ phase: string; option: string }>;
  linked_icd_entities: Array<{ key?: string; code?: string; title: string }>;
  references_meta: Array<{ title: string; publisher: string; licence: string }>;
  verificationFlags: string[];
  reviews: Array<{ version: number; from_status: string; to_status: string; note: string | null; created_at: string }>;
};

function ProtocolList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="text-xs font-semibold text-muted uppercase">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-text">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function JsonTextareaField({
  id,
  name,
  label,
  defaultValue,
  rows = 4,
}: {
  id: string;
  name: string;
  label: string;
  defaultValue: string;
  rows?: number;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted">
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        defaultValue={defaultValue}
        className={`${inputClass} min-h-24 py-2 font-mono text-xs`}
        required
      />
    </div>
  );
}

export function PathwayEditorialCard({
  pathway,
  canEdit,
  canApprove,
}: {
  pathway: AdminPathway;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [editState, editAction, editPending] = useActionState<PathwayAdminState, FormData>(updatePathwayDraftAction, {});
  const [detailsState, detailsAction, detailsPending] = useActionState<PathwayAdminState, FormData>(
    updatePathwayDetailsAction,
    {},
  );
  const [subState, subAction, subPending] = useActionState<PathwayAdminState, FormData>(submitPathwayAction, {});
  const [revState, revAction, revPending] = useActionState<PathwayAdminState, FormData>(reviewPathwayAction, {});
  const [reopenState, reopenAction, reopenPending] = useActionState<PathwayAdminState, FormData>(
    reopenPathwayAction,
    {},
  );

  const editable = canEdit && (pathway.status === "draft" || pathway.status === "submitted");

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong capitalize">
              {pathway.status}
            </span>
            <span className="rounded-full bg-surface-2 px-2.5 py-0.5 capitalize text-muted">
              {pathway.severity_tier} · {pathway.review_interval_months}m review
            </span>
            <span className="text-muted">v{pathway.current_version}</span>
            {pathway.verificationFlags.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--st-unknown-bg)] px-2.5 py-0.5 font-medium text-[var(--st-unknown)]">
                <AlertTriangle aria-hidden className="size-3" />
                {pathway.verificationFlags.length} item(s) need verification
              </span>
            )}
          </div>
          <h3 className="mt-2 text-base font-semibold">{pathway.title}</h3>
          <p className="mt-1 text-sm text-muted">{pathway.summary}</p>
          <p className="mt-2 text-xs text-muted">
            Red flags: {pathway.red_flags.length} · Decision steps: {pathway.decision_branches.length} · Investigations:{" "}
            {pathway.investigations.length} · ICD-11 links: {pathway.linked_icd_entities.length} · References:{" "}
            {pathway.references_meta.length}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {pathway.status === "published" && (
            <Link
              href={`/app/clinical/pathways/${pathway.slug}`}
              className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-xs font-medium hover:bg-surface-2"
            >
              View live
            </Link>
          )}
          <Button type="button" variant="secondary" onClick={() => setExpanded((v) => !v)}>
            {expanded ? <ChevronUp aria-hidden className="size-4" /> : <ChevronDown aria-hidden className="size-4" />}
            Review
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="mt-5 space-y-5 border-t border-border pt-5">
          {pathway.verificationFlags.length > 0 && (
            <div className="rounded-xl border border-warning/30 bg-[var(--st-unknown-bg)]/45 p-3 text-xs">
              <p className="font-semibold text-[var(--st-unknown)]">Pre-publication verification reminders</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-text">
                {pathway.verificationFlags.map((flag) => (
                  <li key={flag}>{flag}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Full Specialist Protocol Preview */}
          <div className="space-y-4 rounded-xl border border-border bg-surface-2/40 p-4">
            <h4 className="text-sm font-semibold">Specialist Protocol Inspection</h4>

            <div className="grid gap-4 md:grid-cols-2">
              <ProtocolList title="Entry criteria" items={pathway.entry_criteria} />
              <ProtocolList title="Initial assessment" items={pathway.initial_assessment} />
            </div>

            <div>
              <p className="text-xs font-semibold text-danger uppercase">Red flags &amp; immediate escalation</p>
              <ul className="mt-1.5 space-y-1.5 text-xs">
                {pathway.red_flags.map((rf, idx) => (
                  <li key={idx} className="rounded-lg border border-border bg-surface p-2.5">
                    <span className="font-semibold">{rf.trigger}:</span> {rf.action}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold text-muted uppercase">Decision branches</p>
              <ul className="mt-1.5 space-y-1.5 text-xs">
                {pathway.decision_branches.map((br, idx) => (
                  <li key={idx} className="rounded-lg border border-border bg-surface p-2.5">
                    <p className="font-semibold">{br.step}</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
                      {br.options.map((opt) => (
                        <li key={opt}>{opt}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold text-muted uppercase">Investigations</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {pathway.investigations.map((inv, idx) => (
                    <li key={idx}>
                      <strong>{inv.name}</strong> ({inv.urgency}) — {inv.rationale}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted uppercase">Management options</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {pathway.management_options.map((mg, idx) => (
                    <li key={idx}>
                      <strong>{mg.phase}:</strong> {mg.option}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <ProtocolList title="Monitoring" items={pathway.monitoring} />
              <ProtocolList title="Escalation criteria" items={pathway.escalation_criteria} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold text-muted uppercase">Linked WHO ICD-11 entities</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {pathway.linked_icd_entities.map((icd, idx) => (
                    <li key={idx}>
                      {icd.code ? <code className="font-mono font-semibold">{icd.code}</code> : null}{" "}
                      {icd.key ? <span className="text-muted">({icd.key})</span> : null} · {icd.title}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted uppercase">References &amp; licence basis</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {pathway.references_meta.map((ref, idx) => (
                    <li key={idx}>
                      <strong>{ref.title}</strong> — {ref.publisher} (<em>{ref.licence}</em>)
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {editable && (
            <>
              <form action={editAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="pathwayId" value={pathway.id} />
                <h4 className="text-sm font-semibold">Edit pathway summary &amp; severity</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`pw-title-${pathway.id}`} className="mb-1 block text-xs text-muted">
                      Title
                    </label>
                    <input
                      id={`pw-title-${pathway.id}`}
                      name="title"
                      defaultValue={pathway.title}
                      maxLength={160}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor={`pw-sev-${pathway.id}`} className="mb-1 block text-xs text-muted">
                      Severity tier
                    </label>
                    <select
                      id={`pw-sev-${pathway.id}`}
                      name="severity_tier"
                      defaultValue={pathway.severity_tier}
                      className={inputClass}
                    >
                      <option value="emergency">Emergency</option>
                      <option value="urgent">Urgent</option>
                      <option value="specialist">Specialist</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor={`pw-sum-${pathway.id}`} className="mb-1 block text-xs text-muted">
                    Summary
                  </label>
                  <textarea
                    id={`pw-sum-${pathway.id}`}
                    name="summary"
                    rows={2}
                    defaultValue={pathway.summary}
                    maxLength={800}
                    className={`${inputClass} min-h-20 py-2`}
                    required
                  />
                </div>
                {editState.error && <p role="alert" className="text-xs text-danger">{editState.error}</p>}
                {editState.ok && <p role="status" className="text-xs text-accent-strong">{editState.ok}</p>}
                <Button type="submit" variant="secondary" disabled={editPending}>Save metadata</Button>
              </form>

              <form action={detailsAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="pathwayId" value={pathway.id} />
                <h4 className="text-sm font-semibold">Revise protocol criteria, WHO ICD-11 links &amp; citations</h4>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label htmlFor={`pw-entry-${pathway.id}`} className="mb-1 block text-xs text-muted">
                      Entry criteria (one per line)
                    </label>
                    <textarea
                      id={`pw-entry-${pathway.id}`}
                      name="entry_criteria"
                      rows={3}
                      defaultValue={pathway.entry_criteria.join("\n")}
                      className={`${inputClass} min-h-20 py-2 text-xs`}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor={`pw-init-${pathway.id}`} className="mb-1 block text-xs text-muted">
                      Initial assessment (one per line)
                    </label>
                    <textarea
                      id={`pw-init-${pathway.id}`}
                      name="initial_assessment"
                      rows={3}
                      defaultValue={pathway.initial_assessment.join("\n")}
                      className={`${inputClass} min-h-20 py-2 text-xs`}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor={`pw-mon-${pathway.id}`} className="mb-1 block text-xs text-muted">
                      Monitoring (one per line)
                    </label>
                    <textarea
                      id={`pw-mon-${pathway.id}`}
                      name="monitoring"
                      rows={3}
                      defaultValue={pathway.monitoring.join("\n")}
                      className={`${inputClass} min-h-20 py-2 text-xs`}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor={`pw-esc-${pathway.id}`} className="mb-1 block text-xs text-muted">
                      Escalation criteria (one per line)
                    </label>
                    <textarea
                      id={`pw-esc-${pathway.id}`}
                      name="escalation_criteria"
                      rows={3}
                      defaultValue={pathway.escalation_criteria.join("\n")}
                      className={`${inputClass} min-h-20 py-2 text-xs`}
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <JsonTextareaField
                    id={`pw-rf-${pathway.id}`}
                    name="red_flags_json"
                    label="Red flags (JSON array of { trigger, action })"
                    defaultValue={JSON.stringify(pathway.red_flags, null, 2)}
                  />
                  <JsonTextareaField
                    id={`pw-br-${pathway.id}`}
                    name="decision_branches_json"
                    label="Decision branches (JSON array of { step, options[] })"
                    defaultValue={JSON.stringify(pathway.decision_branches, null, 2)}
                  />
                  <JsonTextareaField
                    id={`pw-inv-${pathway.id}`}
                    name="investigations_json"
                    label="Investigations (JSON array of { name, urgency, rationale })"
                    defaultValue={JSON.stringify(pathway.investigations, null, 2)}
                  />
                  <JsonTextareaField
                    id={`pw-mg-${pathway.id}`}
                    name="management_options_json"
                    label="Management options (JSON array of { phase, option })"
                    defaultValue={JSON.stringify(pathway.management_options, null, 2)}
                  />
                  <JsonTextareaField
                    id={`pw-icd-${pathway.id}`}
                    name="linked_icd_json"
                    label="Linked WHO ICD-11 entities (JSON array of { key?, code?, title })"
                    defaultValue={JSON.stringify(pathway.linked_icd_entities, null, 2)}
                  />
                  <JsonTextareaField
                    id={`pw-refs-${pathway.id}`}
                    name="references_meta_json"
                    label="References & licence metadata (JSON array of { title, publisher, licence })"
                    defaultValue={JSON.stringify(pathway.references_meta, null, 2)}
                  />
                </div>

                {detailsState.error && <p role="alert" className="text-xs text-danger">{detailsState.error}</p>}
                {detailsState.ok && <p role="status" className="text-xs text-accent-strong">{detailsState.ok}</p>}
                <Button type="submit" variant="secondary" disabled={detailsPending}>
                  {detailsPending ? "Saving protocol…" : "Save full protocol & citations"}
                </Button>
              </form>
            </>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {canEdit && pathway.status === "draft" && (
              <form action={subAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="pathwayId" value={pathway.id} />
                <h4 className="text-sm font-semibold">Submit for specialist review</h4>
                <label htmlFor={`pw-sub-note-${pathway.id}`} className="sr-only">
                  Submission note for reviewer
                </label>
                <input
                  id={`pw-sub-note-${pathway.id}`}
                  name="note"
                  placeholder="Submission note for reviewer"
                  className={inputClass}
                />
                {subState.error && <p role="alert" className="text-xs text-danger">{subState.error}</p>}
                {subState.ok && <p role="status" className="text-xs text-accent-strong">{subState.ok}</p>}
                <Button type="submit" disabled={subPending}>Submit pathway</Button>
              </form>
            )}

            {canApprove && (pathway.status === "submitted" || pathway.status === "approved") && (
              <form action={revAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="pathwayId" value={pathway.id} />
                <h4 className="text-sm font-semibold">Specialist peer review &amp; RAG publication</h4>
                <label htmlFor={`pw-dec-${pathway.id}`} className="sr-only">
                  Review decision
                </label>
                <select id={`pw-dec-${pathway.id}`} name="decision" defaultValue="published" className={inputClass}>
                  <option value="published">Approve &amp; publish (sync to RAG)</option>
                  <option value="approved">Mark approved (staged)</option>
                  <option value="draft">Return to draft for edits</option>
                </select>
                <label htmlFor={`pw-rev-note-${pathway.id}`} className="sr-only">
                  Peer-review verification note
                </label>
                <input
                  id={`pw-rev-note-${pathway.id}`}
                  name="note"
                  placeholder="Peer-review verification note"
                  className={inputClass}
                />
                {revState.error && <p role="alert" className="text-xs text-danger">{revState.error}</p>}
                {revState.ok && <p role="status" className="text-xs text-accent-strong">{revState.ok}</p>}
                <Button type="submit" disabled={revPending}>Record specialist decision</Button>
              </form>
            )}

            {canEdit && (pathway.status === "published" || pathway.status === "approved" || pathway.status === "archived") && (
              <form action={reopenAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="pathwayId" value={pathway.id} />
                <h4 className="text-sm font-semibold">Reopen for next revision</h4>
                <p className="text-xs text-muted">Archives active RAG chunks and bumps version until peer review completes.</p>
                <label htmlFor={`pw-reopen-note-${pathway.id}`} className="sr-only">
                  Reason for revision
                </label>
                <input
                  id={`pw-reopen-note-${pathway.id}`}
                  name="note"
                  placeholder="Reason for revision"
                  className={inputClass}
                />
                {reopenState.error && <p role="alert" className="text-xs text-danger">{reopenState.error}</p>}
                {reopenState.ok && <p role="status" className="text-xs text-accent-strong">{reopenState.ok}</p>}
                <Button type="submit" variant="secondary" disabled={reopenPending}>Reopen as draft</Button>
              </form>
            )}
          </div>

          {pathway.reviews.length > 0 && (
            <div className="rounded-xl bg-surface-2 p-3 text-xs">
              <p className="font-semibold text-muted uppercase">Audit trail</p>
              <ul className="mt-2 space-y-1">
                {pathway.reviews.slice(0, 5).map((r, i) => (
                  <li key={i}>
                    v{r.version}: {r.from_status} &rarr; <strong>{r.to_status}</strong>
                    {r.note ? ` — ${r.note}` : ""}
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
