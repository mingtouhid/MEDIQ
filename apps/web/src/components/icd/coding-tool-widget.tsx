"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import * as ECT from "@whoicd/icd11ect";
import "@whoicd/icd11ect/style.css";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { entityKey, SUPPORTED_ICD_RELEASES, type IcdReleaseId } from "@/lib/icd/shared";
import { SaveToSessionPanel, type CodingSessionSummary } from "@/components/icd/save-to-session";

type PickedEntity = {
  key: string;
  uri: string;
  foundationUri: string | null;
  code: string | null;
  title: string;
};

export function CodingToolWidget({
  defaultRelease,
  sessions,
  sourceKind,
  canSave,
}: {
  defaultRelease: IcdReleaseId;
  sessions: CodingSessionSummary[];
  sourceKind: "official" | "test";
  canSave: boolean;
}) {
  const [release, setRelease] = useState<IcdReleaseId>(defaultRelease);
  const [picked, setPicked] = useState<PickedEntity | null>(null);

  useEffect(() => {
    ECT.Handler.configure(
      {
        apiServerUrl: "/api/v1/icd/ect",
        apiSecured: false,
        icdMinorVersion: release,
        icdLinearization: "mms",
        language: "en",
        popupMode: false,
      },
      {
        selectedEntityFunction: (entity) => {
          const uri = entity.linearizationUri || entity.uri || "";
          const key = entityKey(uri);
          if (!key) return;
          setPicked({
            key,
            uri,
            foundationUri: entity.foundationUri ?? null,
            code: entity.code ?? null,
            title: entity.title || entity.selectedText || "Selected ICD-11 entity",
          });
        },
      },
    );
  }, [release]);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">WHO ICD-11 Embedded Coding Tool</h2>
            <p className="text-xs text-muted">
              Powered by WHO&apos;s Embedded Classification Tools via MEDIQ&apos;s server proxy (credentials remain server-side).
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted">
            Release
            <select
              value={release}
              onChange={(e) => {
                setPicked(null);
                setRelease(e.target.value as IcdReleaseId);
              }}
              className="min-h-10 rounded-lg border border-border-strong bg-surface px-2.5 text-sm text-text"
            >
              {SUPPORTED_ICD_RELEASES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>

        {/* ECT ships light-surface CSS; keep an explicit light surface for contrast in both themes. */}
        <div className="rounded-xl border border-border bg-white p-4 text-[#14181f]">
          <label htmlFor="ect-input-1" className="mb-2 block text-xs font-medium text-[#5b6472]">
            Type a diagnostic term, synonym or ICD-11 code
          </label>
          <input
            id="ect-input-1"
            type="text"
            className="ctw-input mb-3 block min-h-11 w-full rounded-lg border border-[#c9ced6] bg-white px-3 text-sm text-[#14181f]"
            autoComplete="off"
            data-ctw-ino="1"
            placeholder="e.g. recurrent depressive disorder, catatonia, bipolar"
          />
          <div className="ctw-window min-h-40" data-ctw-ino="1" />
        </div>
      </Card>

      <div className="grid content-start gap-4">
        {picked ? (
          <>
            <Card>
              <p className="text-xs font-semibold tracking-wide text-accent uppercase">Selected ICD-11 concept</p>
              <h3 className="mt-1 text-lg font-semibold">
                {picked.code && <span className="mr-2 font-mono text-accent-strong">{picked.code}</span>}
                {picked.title}
              </h3>
              <p className="mt-1 text-xs text-muted break-all">{picked.uri}</p>
              <Link
                href={`/app/icd/entity/${picked.key}?release=${encodeURIComponent(release)}`}
                className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-accent-strong underline"
              >
                Open full entity details &amp; postcoordination <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            </Card>
            <SaveToSessionPanel
              sessions={sessions}
              release={release}
              entityKey={picked.key}
              entityUri={picked.uri}
              foundationUri={picked.foundationUri}
              code={picked.code}
              title={picked.title}
              sourceKind={sourceKind}
              disabled={!canSave}
            />
          </>
        ) : (
          <Card>
            <h3 className="text-sm font-semibold">Select a concept to code</h3>
            <p className="mt-1 text-sm text-muted">
              Search in the WHO Embedded Coding Tool on the left and click a result to inspect it or save it to a Coding Session.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
