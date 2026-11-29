import Link from "next/link";
import { ArrowRight, FileCheck2, GitBranch, ShieldAlert, ShieldCheck } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { ClinicalTabs } from "@/components/clinical/clinical-tabs";
import { getViewer } from "@/lib/auth";
import { PSYCHIATRY_PATHWAY_DIRECTORY } from "@/lib/clinical/shared";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Clinical · Psychiatry pathways" };

type PublishedPathwayRow = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  severity_tier: string;
  current_version: number;
  review_interval_months: number;
  published_at: string | null;
  next_review_at: string | null;
};

export default async function PathwaysIndexPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const isEditor = viewer?.mode === "signed-in" && viewer.roles.includes("faculty_editor");

  let published: PublishedPathwayRow[] = [];
  if (supabase && viewer?.mode === "signed-in") {
    const { data } = await supabase
      .from("clinical_pathways")
      .select("id, slug, title, summary, severity_tier, current_version, review_interval_months, published_at, next_review_at")
      .eq("status", "published")
      .order("title", { ascending: true });
    published = (data ?? []) as PublishedPathwayRow[];
  }

  const publishedMap = new Map(published.map((p) => [p.slug, p]));
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <>
      <PageHeader
        eyebrow="Clinical Governance"
        title="Psychiatry Clinical Pathways"
        description="12 high-acuity Psychiatry clinical pathways. Full protocols are presented and indexed for RAG strictly after specialist MFA review and sign-off."
        actions={
          isEditor ? (
            <Link
              href="/admin/pathways"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium hover:bg-surface-2"
            >
              <FileCheck2 aria-hidden className="size-4 text-accent" />
              Review pathway queue
            </Link>
          ) : undefined
        }
      />
      <ClinicalTabs />

      <div className="mb-6 rounded-2xl border border-border bg-surface p-4 text-xs text-muted flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck aria-hidden className="size-4 text-accent" />
          <span>
            Showing <strong>{published.length}</strong> specialist-approved pathway(s) live in production RAG ·{" "}
            <strong>{PSYCHIATRY_PATHWAY_DIRECTORY.length - published.length}</strong> pending editorial approval.
          </span>
        </div>
        {isEditor && (
          <Link href="/admin/pathways" className="font-medium text-accent-strong hover:underline">
            Open specialist approval workflow
          </Link>
        )}
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PSYCHIATRY_PATHWAY_DIRECTORY.map((item) => {
          const live = publishedMap.get(item.slug);
          const emergency = item.tier === "emergency";
          return (
            <li key={item.slug}>
              <Card className="flex h-full flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                        emergency
                          ? "bg-[var(--st-contradictory-bg)] text-[var(--st-contradictory)]"
                          : "bg-[var(--st-unknown-bg)] text-[var(--st-unknown)]"
                      }`}
                    >
                      <ShieldAlert aria-hidden className="size-3" />
                      {emergency ? "Emergency · 6m review" : "Urgent · 6m review"}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-medium ${
                        live
                          ? "bg-[var(--st-confirmed-bg)] text-[var(--st-confirmed)]"
                          : "bg-surface-2 text-muted"
                      }`}
                    >
                      {live ? `Published v${live.current_version}` : "Pending specialist sign-off"}
                    </span>
                  </div>

                  <h2 className="mt-3 flex items-center gap-2 text-base font-semibold">
                    <GitBranch aria-hidden className="size-4 shrink-0 text-accent" />
                    {item.title}
                  </h2>

                  <p className="mt-1.5 text-sm text-muted">
                    {live
                      ? live.summary
                      : "Authored in editorial queue awaiting MFA-verified faculty review before presentation as approved clinical guidance."}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs">
                  {live ? (
                    <>
                      <span className="text-muted">
                        {live.next_review_at ? `Review due ${fmt.format(new Date(live.next_review_at))}` : "Specialist verified"}
                      </span>
                      <Link
                        href={`/app/clinical/pathways/${item.slug}`}
                        className="inline-flex items-center gap-1 font-medium text-accent-strong hover:underline"
                      >
                        Open protocol
                        <ArrowRight aria-hidden className="size-3.5" />
                      </Link>
                    </>
                  ) : (
                    <>
                      <span className="text-muted">Governance-locked draft</span>
                      <Link
                        href={`/app/clinical/pathways/${item.slug}`}
                        className="font-medium text-muted hover:text-text"
                      >
                        Check status
                      </Link>
                    </>
                  )}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
