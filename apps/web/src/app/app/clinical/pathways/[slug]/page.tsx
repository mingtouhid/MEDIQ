import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ShieldAlert, ShieldCheck, AlertTriangle } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { ClinicalTabs } from "@/components/clinical/clinical-tabs";
import { BookmarkButton } from "@/components/workspace/bookmark-button";
import { getViewer } from "@/lib/auth";
import { PSYCHIATRY_PATHWAY_DIRECTORY } from "@/lib/clinical/shared";
import { createClient } from "@/lib/supabase/server";
import { PathwayDecisionExplorer, type DecisionBranch } from "./decision-explorer";

export async function generateMetadata({ params }: PageProps<"/app/clinical/pathways/[slug]">) {
  const { slug } = await params;
  return { title: `Pathway · ${slug}` };
}

type FullPathwayRow = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  severity_tier: string;
  current_version: number;
  review_interval_months: number;
  entry_criteria: string[];
  initial_assessment: string[];
  red_flags: Array<{ trigger: string; action: string }>;
  decision_branches: DecisionBranch[];
  investigations: Array<{ name: string; urgency: string; rationale: string }>;
  management_options: Array<{ phase: string; option: string }>;
  monitoring: string[];
  escalation_criteria: string[];
  linked_icd_entities: Array<{ key?: string; code?: string; title: string }>;
  references_meta: Array<{ title: string; publisher: string; licence: string }>;
  published_at: string | null;
  next_review_at: string | null;
};

export default async function PathwayDetailPage({ params }: PageProps<"/app/clinical/pathways/[slug]">) {
  const { slug } = await params;
  const knownDirectoryEntry = PSYCHIATRY_PATHWAY_DIRECTORY.find((p) => p.slug === slug);

  const viewer = await getViewer();
  const supabase = await createClient();
  const isEditor = viewer?.mode === "signed-in" && viewer.roles.includes("faculty_editor");

  let pathway: FullPathwayRow | null = null;
  let savedBookmark = false;

  if (supabase && viewer?.mode === "signed-in") {
    const [{ data }, { data: bm }] = await Promise.all([
      supabase
        .from("clinical_pathways")
        .select("*")
        .eq("slug", slug)
        .eq("status", "published")
        .maybeSingle(),
      supabase
        .from("bookmarks")
        .select("id")
        .eq("owner_id", viewer.id)
        .eq("kind", "pathway")
        .eq("ref", slug)
        .maybeSingle(),
    ]);
    pathway = (data as FullPathwayRow | null) ?? null;
    savedBookmark = Boolean(pathway && bm);
  }

  if (!pathway && !knownDirectoryEntry) notFound();

  if (!pathway) {
    return (
      <>
        <nav aria-label="Breadcrumb" className="mb-3">
          <Link href="/app/clinical/pathways" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text">
            <ChevronLeft aria-hidden className="size-4" />
            All Psychiatry pathways
          </Link>
        </nav>
        <PageHeader
          eyebrow="Clinical Governance"
          title={knownDirectoryEntry?.title ?? slug}
          description="Specialist sign-off required prior to protocol release."
        />
        <ClinicalTabs />
        <Card className="max-w-3xl">
          <div className="flex items-center gap-2 text-warning">
            <AlertTriangle aria-hidden className="size-5" />
            <h2 className="text-base font-semibold">Pending specialist approval</h2>
          </div>
          <p className="mt-2 text-sm text-muted">
            MEDIQ never displays unreviewed clinical pathway protocols as approved guidance or injects draft protocols into AI retrieval. A faculty editor with MFA (aal2) must review references, red flags and escalation criteria before publication.
          </p>
          {isEditor && (
            <Link
              href="/admin/pathways"
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-strong"
            >
              Review and publish in Editorial Studio
            </Link>
          )}
        </Card>
      </>
    );
  }

  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3">
        <Link href="/app/clinical/pathways" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text">
          <ChevronLeft aria-hidden className="size-4" />
          All Psychiatry pathways
        </Link>
      </nav>

      <PageHeader
        eyebrow={`Specialist-Reviewed Pathway · v${pathway.current_version}`}
        title={pathway.title}
        description={pathway.summary}
        actions={
          <BookmarkButton
            kind="pathway"
            refKey={pathway.slug}
            label={pathway.title}
            initialSaved={savedBookmark}
            revalidateTarget={`/app/clinical/pathways/${pathway.slug}`}
          />
        }
      />
      <ClinicalTabs />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card className="border-[var(--st-contradictory)]/40 bg-[var(--st-contradictory-bg)]/40">
            <div className="flex items-center gap-2">
              <ShieldAlert aria-hidden className="size-5 text-[var(--st-contradictory)]" />
              <h2 className="text-base font-semibold">Red flags &amp; immediate escalation triggers</h2>
            </div>
            <ul className="mt-3 space-y-2.5">
              {pathway.red_flags.map((rf, idx) => (
                <li key={idx} className="rounded-xl border border-border bg-surface p-3.5 text-sm">
                  <p className="font-semibold text-[var(--st-contradictory)]">Trigger: {rf.trigger}</p>
                  <p className="mt-1 text-xs text-muted">{rf.action}</p>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Interactive decision branches</h2>
            <p className="mt-1 mb-4 text-xs text-muted">Inspect branch criteria step by step for bedside clarity.</p>
            <PathwayDecisionExplorer branches={pathway.decision_branches} />
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="text-base font-semibold">Entry criteria</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm text-muted">
                {pathway.entry_criteria.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="text-base font-semibold">Initial clinical assessment</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm text-muted">
                {pathway.initial_assessment.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </Card>
          </div>

          <Card>
            <h2 className="text-base font-semibold">Investigations &amp; non-prescriptive management considerations</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold text-muted uppercase">Priority investigations</h3>
                <ul className="mt-2 space-y-2">
                  {pathway.investigations.map((inv, idx) => (
                    <li key={idx} className="rounded-xl border border-border p-3 text-xs">
                      <p className="text-sm font-semibold">{inv.name} ({inv.urgency})</p>
                      <p className="mt-1 text-muted">{inv.rationale}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-muted uppercase">Management options &amp; precautions</h3>
                <ul className="mt-2 space-y-2">
                  {pathway.management_options.map((m, idx) => (
                    <li key={idx} className="rounded-xl border border-border p-3 text-xs">
                      <p className="font-semibold text-accent-strong uppercase">{m.phase}</p>
                      <p className="mt-1 text-sm">{m.option}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <div className="flex items-center gap-2">
              <ShieldCheck aria-hidden className="size-4 text-accent" />
              <h2 className="text-sm font-semibold">Governance &amp; review schedule</h2>
            </div>
            <dl className="mt-3 space-y-2 text-xs">
              <div><dt className="text-muted">Severity tier</dt><dd className="font-medium capitalize">{pathway.severity_tier}</dd></div>
              <div><dt className="text-muted">Version</dt><dd className="font-medium">v{pathway.current_version}</dd></div>
              <div><dt className="text-muted">Published</dt><dd className="font-medium">{pathway.published_at ? fmt.format(new Date(pathway.published_at)) : "—"}</dd></div>
              <div><dt className="text-muted">Next mandatory review ({pathway.review_interval_months}m)</dt><dd className="font-medium">{pathway.next_review_at ? fmt.format(new Date(pathway.next_review_at)) : "—"}</dd></div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold">Monitoring &amp; escalation</h2>
            <p className="mt-2 text-xs font-semibold text-muted uppercase">Monitoring</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-muted">
              {pathway.monitoring.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs font-semibold text-muted uppercase">Escalation triggers</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-muted">
              {pathway.escalation_criteria.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold">Linked WHO ICD-11 concepts</h2>
            <ul className="mt-2 space-y-1.5 text-xs">
              {pathway.linked_icd_entities.map((icd, idx) => (
                <li key={idx}>
                  <Link
                    href={icd.key ? `/app/icd/entity/${icd.key}` : `/app/icd?q=${encodeURIComponent(icd.code ?? icd.title)}`}
                    className="block rounded-lg bg-surface-2 px-2.5 py-2 font-medium hover:bg-accent-soft"
                  >
                    {icd.code ? `${icd.code} · ` : ""}{icd.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold">Guideline references</h2>
            <ul className="mt-2 space-y-2 text-xs">
              {pathway.references_meta.map((r, idx) => (
                <li key={idx} className="rounded-lg bg-surface-2 p-2.5">
                  <p className="font-medium">{r.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{r.publisher} · {r.licence}</p>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
