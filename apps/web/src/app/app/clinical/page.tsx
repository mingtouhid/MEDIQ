import Link from "next/link";
import { Stethoscope, Plus, ArrowRight, ShieldAlert, GitBranch, ShieldCheck } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { buttonClass } from "@/components/ui/button";
import { ClinicalTabs } from "@/components/clinical/clinical-tabs";
import { FindingStateChip } from "@/components/ui/finding-state";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PSYCHIATRY_PATHWAY_DIRECTORY } from "@/lib/clinical/shared";

export const metadata = { title: "Clinical · Case solver" };

type CaseListItem = {
  id: string;
  title: string;
  care_setting: string;
  age_band: string;
  chief_complaint: string;
  status: string;
  redaction_count: number;
  last_analysed_at: string | null;
  updated_at: string;
};

export default async function ClinicalHomePage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  let cases: CaseListItem[] = [];
  let publishedPathwaySlugs = new Set<string>();

  if (signedIn && supabase) {
    const [{ data: cRows }, { data: pRows }] = await Promise.all([
      supabase
        .from("clinical_cases")
        .select("id, title, care_setting, age_band, chief_complaint, status, redaction_count, last_analysed_at, updated_at")
        .order("updated_at", { ascending: false })
        .limit(40),
      supabase.from("clinical_pathways").select("slug").eq("status", "published"),
    ]);
    cases = (cRows ?? []) as CaseListItem[];
    publishedPathwaySlugs = new Set((pRows ?? []).map((p) => p.slug));
  }

  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  return (
    <>
      <PageHeader
        eyebrow="Psychiatry Clinical Intelligence"
        title="Clinical Case Solver"
        description="Structured and free-text psychiatric case solving with explicit finding states, deterministic safety checks, differential reasoning, WHO ICD-11 mapping and editable draft notes."
        actions={
          <Link href="/app/clinical/new" className={buttonClass("primary")}>
            <Plus aria-hidden className="size-4" />
            New case intake
          </Link>
        }
      />
      <ClinicalTabs />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {cases.length === 0 ? (
            <Card className="flex flex-col items-start gap-3 py-12">
              <span className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent-strong">
                <Stethoscope aria-hidden className="size-5" />
              </span>
              <h2 className="text-base font-semibold">
                {signedIn ? "No anonymised clinical cases yet" : "Sign in to open a private clinical case"}
              </h2>
              <p className="max-w-2xl text-sm text-muted">
                Start a structured + free-text Psychiatry intake. MEDIQ preserves unknown, not assessed and contradictory states explicitly, runs deterministic red-flag triage, retrieves curated guidelines and WHO ICD-11 entities, and tracks unverified documentation drafts until you accept them.
              </p>
              <Link href="/app/clinical/new" className={buttonClass("primary")}>
                <Plus aria-hidden className="size-4" />
                Start anonymised case intake
              </Link>
            </Card>
          ) : (
            <ul className="space-y-3">
              {cases.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/app/clinical/cases/${c.id}`}
                    className="group block rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-border-strong"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong capitalize">
                            {c.status}
                          </span>
                          <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-muted capitalize">
                            {c.care_setting.replace("_", " ")}
                          </span>
                          <span className="text-muted capitalize">{c.age_band.replace("_", " ")}</span>
                          {c.redaction_count > 0 && (
                            <span className="rounded-full bg-[var(--st-unknown-bg)] px-2.5 py-0.5 font-medium text-[var(--st-unknown)]">
                              {c.redaction_count} PII item(s) stripped
                            </span>
                          )}
                        </div>
                        <h2 className="mt-2 text-base font-semibold group-hover:text-accent-strong">{c.title}</h2>
                        {c.chief_complaint && <p className="mt-1 text-sm text-muted">{c.chief_complaint}</p>}
                        <p className="mt-2 text-xs text-muted">
                          Updated {fmt.format(new Date(c.updated_at))}
                          {c.last_analysed_at ? ` · Last evaluated ${fmt.format(new Date(c.last_analysed_at))}` : ""}
                        </p>
                      </div>
                      <ArrowRight aria-hidden className="mt-1 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="grid content-start gap-4">
          <Card>
            <div className="flex items-center gap-2">
              <ShieldAlert aria-hidden className="size-5 text-warning" />
              <h2 className="text-sm font-semibold">Clinical safety &amp; privacy boundary</h2>
            </div>
            <p className="mt-2 text-sm text-muted">
              Do not enter names, phone numbers, addresses, hospital IDs or other direct patient identifiers. Cases are owner-only (administrators cannot read them). MEDIQ supports clinical reasoning and never autonomously diagnoses, prescribes or signs documents.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <FindingStateChip state="present" />
              <FindingStateChip state="absent" />
              <FindingStateChip state="not_assessed" />
              <FindingStateChip state="unknown" />
              <FindingStateChip state="contradictory" />
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitBranch aria-hidden className="size-4 text-accent" />
                <h2 className="text-sm font-semibold">12 Psychiatry Pathways</h2>
              </div>
              <Link href="/app/clinical/pathways" className="text-xs font-medium text-accent-strong hover:underline">
                View all
              </Link>
            </div>
            <p className="mt-1 text-xs text-muted">
              {publishedPathwaySlugs.size} published · {PSYCHIATRY_PATHWAY_DIRECTORY.length - publishedPathwaySlugs.size} awaiting specialist review
            </p>
            <ul className="mt-3 space-y-1.5 text-xs">
              {PSYCHIATRY_PATHWAY_DIRECTORY.slice(0, 6).map((pw) => {
                const isLive = publishedPathwaySlugs.has(pw.slug);
                return (
                  <li key={pw.slug} className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-2.5 py-2">
                    <span className="truncate font-medium">{pw.title}</span>
                    {isLive ? (
                      <Link href={`/app/clinical/pathways/${pw.slug}`} className="shrink-0 font-medium text-accent-strong hover:underline">
                        Open
                      </Link>
                    ) : (
                      <span className="shrink-0 text-muted">In review</span>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
              <ShieldCheck aria-hidden className="size-3.5 text-accent" />
              Only specialist-approved pathways enter live clinical guidance and RAG.
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
