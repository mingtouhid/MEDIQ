import { notFound } from "next/navigation";
import { Card } from "@/components/ui/page-header";
import { getViewer, hasPermission } from "@/lib/auth";
import { findPathwayVerificationFlags } from "@/lib/clinical/pathway-admin";
import { createClient } from "@/lib/supabase/server";
import { PathwayEditorialCard, type AdminPathway } from "./pathway-editor";

export const metadata = { title: "Admin · Clinical pathways" };

export default async function AdminPathwaysPage() {
  const viewer = await getViewer();
  const [canEdit, canApprove] = await Promise.all([hasPermission("content.edit"), hasPermission("content.approve")]);
  if (!viewer || viewer.mode !== "signed-in" || (!canEdit && !canApprove)) notFound();

  const supabase = await createClient();
  const [{ data: pathways }, { data: reviews }] = await Promise.all([
    supabase!
      .from("clinical_pathways")
      .select(
        "id, slug, title, summary, severity_tier, status, current_version, review_interval_months, entry_criteria, initial_assessment, red_flags, decision_branches, investigations, management_options, monitoring, escalation_criteria, linked_icd_entities, references_meta",
      )
      .order("title", { ascending: true }),
    supabase!
      .from("pathway_reviews")
      .select("pathway_id, version, from_status, to_status, note, created_at")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const reviewsByPathway = new Map<string, AdminPathway["reviews"]>();
  for (const rev of reviews ?? []) {
    const arr = reviewsByPathway.get(rev.pathway_id) ?? [];
    arr.push(rev);
    reviewsByPathway.set(rev.pathway_id, arr);
  }

  const items: AdminPathway[] = (pathways ?? []).map((p) => {
    const linkedIcd = Array.isArray(p.linked_icd_entities)
      ? (p.linked_icd_entities as AdminPathway["linked_icd_entities"])
      : [];
    const referencesMeta = Array.isArray(p.references_meta)
      ? (p.references_meta as AdminPathway["references_meta"])
      : [];

    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      summary: p.summary,
      severity_tier: p.severity_tier,
      status: p.status,
      current_version: p.current_version,
      review_interval_months: p.review_interval_months,
      entry_criteria: Array.isArray(p.entry_criteria) ? (p.entry_criteria as string[]) : [],
      initial_assessment: Array.isArray(p.initial_assessment) ? (p.initial_assessment as string[]) : [],
      monitoring: Array.isArray(p.monitoring) ? (p.monitoring as string[]) : [],
      escalation_criteria: Array.isArray(p.escalation_criteria) ? (p.escalation_criteria as string[]) : [],
      red_flags: Array.isArray(p.red_flags) ? (p.red_flags as AdminPathway["red_flags"]) : [],
      decision_branches: Array.isArray(p.decision_branches)
        ? (p.decision_branches as AdminPathway["decision_branches"])
        : [],
      investigations: Array.isArray(p.investigations) ? (p.investigations as AdminPathway["investigations"]) : [],
      management_options: Array.isArray(p.management_options)
        ? (p.management_options as AdminPathway["management_options"])
        : [],
      linked_icd_entities: linkedIcd,
      references_meta: referencesMeta,
      verificationFlags: findPathwayVerificationFlags({
        linked_icd_entities: linkedIcd,
        references_meta: referencesMeta,
      }),
      reviews: reviewsByPathway.get(p.id) ?? [],
    };
  });

  const publishedCount = items.filter((p) => p.status === "published").length;

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">12 Psychiatry Clinical Pathways · Specialist Approval Queue</h2>
            <p className="mt-1 text-xs text-muted">
              Inspect every clinical criterion, red flag, WHO ICD-11 code and source licence before publishing.
              Published pathways become visible to clinicians and sync automatically into RAG (`knowledge_chunks`).
            </p>
          </div>
          <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent-strong">
            {publishedCount}/{items.length} published
          </span>
        </div>
      </Card>

      {items.length === 0 ? (
        <Card className="py-12 text-center text-sm text-muted">No pathways found.</Card>
      ) : (
        <div className="space-y-3">
          {items.map((pw) => (
            <PathwayEditorialCard key={pw.id} pathway={pw} canEdit={canEdit} canApprove={canApprove} />
          ))}
        </div>
      )}
    </div>
  );
}
