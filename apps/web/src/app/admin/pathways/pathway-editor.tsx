"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import {
  reopenPathwayAction,
  reviewPathwayAction,
  submitPathwayAction,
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
  redFlagsCount: number;
  branchesCount: number;
  referencesCount: number;
  reviews: Array<{ version: number; from_status: string; to_status: string; note: string | null; created_at: string }>;
};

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
  const [subState, subAction, subPending] = useActionState<PathwayAdminState, FormData>(submitPathwayAction, {});
  const [revState, revAction, revPending] = useActionState<PathwayAdminState, FormData>(reviewPathwayAction, {});
  const [reopenState, reopenAction, reopenPending] = useActionState<PathwayAdminState, FormData>(reopenPathwayAction, {});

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
          </div>
          <h3 className="mt-2 text-base font-semibold">{pathway.title}</h3>
          <p className="mt-1 text-sm text-muted">{pathway.summary}</p>
          <p className="mt-2 text-xs text-muted">
            Red flags: {pathway.redFlagsCount} · Decision steps: {pathway.branchesCount} · References: {pathway.referencesCount}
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
          {editable && (
            <form action={editAction} className="space-y-3 rounded-xl border border-border p-4">
              <input type="hidden" name="pathwayId" value={pathway.id} />
              <h4 className="text-sm font-semibold">Edit pathway summary &amp; severity</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <input name="title" defaultValue={pathway.title} maxLength={160} className={inputClass} required />
                <select name="severity_tier" defaultValue={pathway.severity_tier} className={inputClass}>
                  <option value="emergency">Emergency</option>
                  <option value="urgent">Urgent</option>
                  <option value="specialist">Specialist</option>
                </select>
              </div>
              <textarea name="summary" rows={2} defaultValue={pathway.summary} maxLength={800} className={`${inputClass} min-h-20 py-2`} required />
              {editState.error && <p role="alert" className="text-xs text-danger">{editState.error}</p>}
              {editState.ok && <p role="status" className="text-xs text-accent-strong">{editState.ok}</p>}
              <Button type="submit" variant="secondary" disabled={editPending}>Save metadata</Button>
            </form>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {canEdit && pathway.status === "draft" && (
              <form action={subAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="pathwayId" value={pathway.id} />
                <h4 className="text-sm font-semibold">Submit for specialist review</h4>
                <input name="note" placeholder="Submission note for reviewer" className={inputClass} />
                {subState.error && <p role="alert" className="text-xs text-danger">{subState.error}</p>}
                {subState.ok && <p role="status" className="text-xs text-accent-strong">{subState.ok}</p>}
                <Button type="submit" disabled={subPending}>Submit pathway</Button>
              </form>
            )}

            {canApprove && (pathway.status === "submitted" || pathway.status === "approved") && (
              <form action={revAction} className="space-y-3 rounded-xl border border-border p-4">
                <input type="hidden" name="pathwayId" value={pathway.id} />
                <h4 className="text-sm font-semibold">Specialist peer review &amp; RAG publication</h4>
                <select name="decision" defaultValue="published" className={inputClass}>
                  <option value="published">Approve &amp; publish (sync to RAG)</option>
                  <option value="approved">Mark approved (staged)</option>
                  <option value="draft">Return to draft for edits</option>
                </select>
                <input name="note" placeholder="Peer-review verification note" className={inputClass} />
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
                <input name="note" placeholder="Reason for revision" className={inputClass} />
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
