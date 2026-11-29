"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { BadgeCheck, HelpCircle, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";
import type { IcdPostcoordinationAxis, IcdReleaseId } from "@/lib/icd/shared";
import { saveCodeToSession, type CodingActionState } from "@/app/app/icd/sessions/actions";

export type CodingSessionSummary = { id: string; title: string; release_id: string };

export function SaveToSessionPanel({
  sessions,
  release,
  entityKey,
  entityUri,
  foundationUri,
  code,
  title,
  sourceKind,
  postcoordination = [],
  disabled,
}: {
  sessions: CodingSessionSummary[];
  release: IcdReleaseId;
  entityKey: string;
  entityUri: string;
  foundationUri: string | null;
  code: string | null;
  title: string;
  sourceKind: "official" | "test";
  postcoordination?: IcdPostcoordinationAxis[];
  disabled: boolean;
}) {
  const [sessionId, setSessionId] = useState(sessions[0]?.id ?? "__new__");
  const [selectedAxes, setSelectedAxes] = useState<Record<string, { code?: string; title: string; key: string | null }>>({});
  const [clusterInput, setClusterInput] = useState("");
  const [validationMsg, setValidationMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [validating, setValidating] = useState(false);
  const [state, action, pending] = useActionState<CodingActionState, FormData>(saveCodeToSession, {});

  const serializedAxes = JSON.stringify({
    axes: Object.entries(selectedAxes).map(([axis, val]) => ({ axis, ...val })),
  });

  async function validateCluster() {
    const c = clusterInput.trim();
    if (!c) return;
    setValidating(true);
    setValidationMsg(null);
    try {
      const res = await fetch("/api/v1/icd/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codeString: c, release }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { codeString: string; stemCode: string | null; axes: { axis: string }[] };
        error?: { message: string };
      };
      if (json.success && json.data) {
        setValidationMsg({
          ok: true,
          text: `Validated against WHO release ${release}: stem ${json.data.stemCode ?? "verified"} (${json.data.axes.length} postcoordination links).`,
        });
      } else {
        setValidationMsg({ ok: false, text: json.error?.message ?? "Could not validate cluster." });
      }
    } catch {
      setValidationMsg({ ok: false, text: "WHO validation service unavailable." });
    } finally {
      setValidating(false);
    }
  }

  return (
    <Card>
      <h2 className="text-base font-semibold">Save to coding session</h2>
      <p className="mt-1 text-xs text-muted">
        Store this entity with release context ({release}) and structured postcoordination. Saved items remain unverified suggestions unless you mark them verified.
      </p>

      <form action={action} className="mt-4 space-y-4">
        <input type="hidden" name="releaseId" value={release} />
        <input type="hidden" name="entityKey" value={entityKey} />
        <input type="hidden" name="entityUri" value={entityUri} />
        <input type="hidden" name="foundationUri" value={foundationUri ?? ""} />
        <input type="hidden" name="code" value={code ?? ""} />
        <input type="hidden" name="title" value={title} />
        <input type="hidden" name="postcoordinationJson" value={serializedAxes} />
        <input type="hidden" name="sourceKind" value={sourceKind} />

        <div>
          <label htmlFor="coding-session" className="mb-1 block text-xs font-medium text-muted">Coding session</label>
          <select
            id="coding-session"
            name="sessionId"
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            disabled={disabled}
            className={inputClass}
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>{s.title} ({s.release_id})</option>
            ))}
            <option value="__new__">+ Create new coding session</option>
          </select>
        </div>

        {sessionId === "__new__" && (
          <div>
            <label htmlFor="new-session-title" className="mb-1 block text-xs font-medium text-muted">New session title (no patient identifiers)</label>
            <input
              id="new-session-title"
              name="newSessionTitle"
              maxLength={200}
              placeholder="e.g. Ward case 14 — differential coding"
              disabled={disabled}
              className={inputClass}
            />
          </div>
        )}

        {postcoordination.length > 0 && (
          <div className="space-y-2 rounded-xl border border-border p-3">
            <p className="text-xs font-medium">Structured postcoordination axes</p>
            {postcoordination.map((axis) => (
              <div key={axis.id} className="space-y-1">
                <label className="block text-xs text-muted">
                  {axis.axisLabel} {axis.required ? "(required)" : "(optional)"}
                </label>
                {axis.scaleEntities.length > 0 ? (
                  <select
                    className={inputClass}
                    disabled={disabled}
                    onChange={(e) => {
                      const val = axis.scaleEntities.find((s) => (s.key ?? s.uri) === e.target.value);
                      setSelectedAxes((prev) => {
                        const copy = { ...prev };
                        if (!val) delete copy[axis.axisLabel];
                        else copy[axis.axisLabel] = { code: val.code, title: val.title, key: val.key };
                        return copy;
                      });
                    }}
                  >
                    <option value="">Not specified</option>
                    {axis.scaleEntities.map((opt) => (
                      <option key={opt.uri} value={opt.key ?? opt.uri}>
                        {opt.code ? `${opt.code} · ` : ""}{opt.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-xs text-muted">No discrete root scale entities returned for this axis.</p>
                )}
              </div>
            ))}
          </div>
        )}

        <div>
          <label htmlFor="cluster-code" className="mb-1 block text-xs font-medium text-muted">
            Optional postcoordinated cluster code to verify via WHO <code className="text-[11px]">codeinfo</code>
          </label>
          <div className="flex gap-2">
            <input
              id="cluster-code"
              name="clusterCode"
              value={clusterInput}
              onChange={(e) => setClusterInput(e.target.value)}
              placeholder={code ? `e.g. ${code}&XK8G` : "e.g. 6A20.0&XK8G"}
              disabled={disabled}
              className={inputClass}
            />
            <Button type="button" variant="secondary" disabled={disabled || validating || !clusterInput.trim()} onClick={validateCluster}>
              {validating ? "Checking…" : "Validate"}
            </Button>
          </div>
          {validationMsg && (
            <p role="status" className={`mt-1.5 flex items-center gap-1.5 text-xs ${validationMsg.ok ? "text-accent-strong" : "text-danger"}`}>
              {validationMsg.ok ? <CheckCircle2 aria-hidden className="size-3.5 shrink-0" /> : <HelpCircle aria-hidden className="size-3.5 shrink-0" />}
              {validationMsg.text}
            </p>
          )}
        </div>

        <label className="flex min-h-11 items-start gap-2.5 text-xs">
          <input type="checkbox" name="clinicianVerified" disabled={disabled} className="mt-0.5 size-4 accent-[var(--accent)]" />
          <span>
            <span className="inline-flex items-center gap-1 font-medium"><BadgeCheck aria-hidden className="size-3.5 text-accent" /> Mark as clinician-verified</span>
            <span className="block text-muted">I have checked the WHO description, inclusions, exclusions and clinical presentation.</span>
          </span>
        </label>

        {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
        {state.ok && (
          <p role="status" className="text-xs text-accent-strong">
            {state.ok} <Link href="/app/icd/sessions" className="underline">Open coding sessions</Link>
          </p>
        )}

        <Button type="submit" disabled={disabled || pending}>
          {disabled ? "Sign in to save" : pending ? "Saving…" : "Save to session"}
        </Button>
      </form>
    </Card>
  );
}
