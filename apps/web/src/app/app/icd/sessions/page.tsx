import Link from "next/link";
import { ListTree, Trash2, BadgeCheck, HelpCircle, ArrowUpRight } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { IcdTabs } from "@/components/icd/icd-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NewSessionForm } from "./new-session-form";
import { deleteCodingResult, deleteCodingSession, toggleResultVerified } from "./actions";

export const metadata = { title: "ICD-11 · Coding sessions" };

type SessionRow = {
  id: string;
  release_id: string;
  title: string;
  notes: string;
  updated_at: string;
};

type ResultRow = {
  id: string;
  session_id: string;
  release_id: string;
  entity_key: string;
  code: string | null;
  title: string;
  postcoordination: { axes?: { axis: string; code?: string; title: string }[] } | null;
  cluster_code: string | null;
  clinician_verified: boolean;
  source_kind: string;
  created_at: string;
};

export default async function IcdSessionsPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  let sessions: SessionRow[] = [];
  let results: ResultRow[] = [];

  if (signedIn && supabase) {
    const [{ data: sData }, { data: rData }] = await Promise.all([
      supabase.from("icd_coding_sessions").select("id, release_id, title, notes, updated_at").order("updated_at", { ascending: false }).limit(50),
      supabase.from("icd_coding_results").select("id, session_id, release_id, entity_key, code, title, postcoordination, cluster_code, clinician_verified, source_kind, created_at").order("created_at", { ascending: false }).limit(200),
    ]);
    sessions = (sData ?? []) as SessionRow[];
    results = (rData ?? []) as ResultRow[];
  }

  const bySession = new Map<string, ResultRow[]>();
  for (const r of results) {
    const arr = bySession.get(r.session_id) ?? [];
    arr.push(r);
    bySession.set(r.session_id, arr);
  }
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  return (
    <>
      <PageHeader
        eyebrow="WHO ICD-11"
        title="Coding sessions"
        description="Save candidate ICD-11 codes, structured postcoordination axes and clinician verification per session. Private to you."
      />
      <IcdTabs />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Card className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 text-base font-semibold">New coding session</h2>
          <NewSessionForm disabled={!signedIn} />
        </Card>

        <div className="space-y-4">
          {sessions.length === 0 ? (
            <Card className="flex flex-col items-center justify-center py-14 text-center">
              <ListTree aria-hidden className="size-8 text-muted" />
              <p className="mt-3 text-sm font-medium">No coding sessions yet</p>
              <p className="mt-1 max-w-md text-sm text-muted">
                {signedIn
                  ? "Create a coding session or save directly from any ICD-11 entity page or the Embedded Coding Tool."
                  : "Sign in with a connected Supabase project to persist ICD-11 coding sessions."}
              </p>
            </Card>
          ) : (
            sessions.map((s) => {
              const items = bySession.get(s.id) ?? [];
              return (
                <Card key={s.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong">Release {s.release_id}</span>
                        <span className="text-muted">Updated {fmt.format(new Date(s.updated_at))}</span>
                      </div>
                      <h3 className="mt-2 text-base font-semibold">{s.title}</h3>
                      {s.notes && <p className="mt-1 text-sm text-muted whitespace-pre-line">{s.notes}</p>}
                    </div>
                    <form action={deleteCodingSession}>
                      <input type="hidden" name="id" value={s.id} />
                      <button type="submit" aria-label={`Delete coding session ${s.title}`} className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger">
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    </form>
                  </div>

                  {items.length === 0 ? (
                    <p className="mt-4 border-t border-border pt-3 text-xs text-muted">
                      No codes saved yet. <Link href={`/app/icd?release=${s.release_id}`} className="underline">Search ICD-11</Link> or open the <Link href="/app/icd/coding-tool" className="underline">Embedded Coding Tool</Link>.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-border border-t border-border">
                      {items.map((item) => {
                        const axes = item.postcoordination?.axes ?? [];
                        return (
                          <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Link href={`/app/icd/entity/${item.entity_key}?release=${item.release_id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold hover:text-accent-strong">
                                  {item.code && <span className="font-mono text-accent-strong">{item.code}</span>}
                                  <span>{item.title}</span>
                                  <ArrowUpRight aria-hidden className="size-3.5 text-muted" />
                                </Link>
                                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${item.clinician_verified ? "bg-[var(--st-confirmed-bg)] text-[var(--st-confirmed)]" : "bg-[var(--st-unknown-bg)] text-[var(--st-unknown)]"}`}>
                                  {item.clinician_verified ? <BadgeCheck aria-hidden className="size-3" /> : <HelpCircle aria-hidden className="size-3" />}
                                  {item.clinician_verified ? "Clinician-verified" : "Suggestion"}
                                </span>
                              </div>
                              {item.cluster_code && (
                                <p className="font-mono text-xs text-muted">Cluster: {item.cluster_code}</p>
                              )}
                              {axes.length > 0 && (
                                <p className="text-xs text-muted">
                                  Postcoordination: {axes.map((a) => `${a.axis}: ${a.code ? `${a.code} ` : ""}${a.title}`).join(" · ")}
                                </p>
                              )}
                              <p className="text-[11px] text-muted">Source: WHO {item.source_kind} API · Release {item.release_id}</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <form action={toggleResultVerified}>
                                <input type="hidden" name="id" value={item.id} />
                                <input type="hidden" name="next" value={item.clinician_verified ? "false" : "true"} />
                                <button type="submit" className="min-h-10 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-surface-2">
                                  {item.clinician_verified ? "Unverify" : "Verify"}
                                </button>
                              </form>
                              <form action={deleteCodingResult}>
                                <input type="hidden" name="id" value={item.id} />
                                <button type="submit" aria-label={`Remove ${item.title}`} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger">
                                  <Trash2 aria-hidden className="size-4" />
                                </button>
                              </form>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
