import { notFound } from "next/navigation";
import { Card } from "@/components/ui/page-header";
import { getViewer, hasPermission } from "@/lib/auth";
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
      .select("id, slug, title, summary, severity_tier, status, current_version, review_interval_months, red_flags, decision_branches, references_meta")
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

  const items: AdminPathway[] = (pathways ?? []).map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    summary: p.summary,
    severity_tier: p.severity_tier,
    status: p.status,
    current_version: p.current_version,
    review_interval_months: p.review_interval_months,
    redFlagsCount: Array.isArray(p.red_flags) ? p.red_flags.length : 0,
    branchesCount: Array.isArray(p.decision_branches) ? p.decision_branches.length : 0,
    referencesCount: Array.isArray(p.references_meta) ? p.references_meta.length : 0,
    reviews: reviewsByPathway.get(p.id) ?? [],
  }));

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-base font-semibold">12 Psychiatry Clinical Pathways · Specialist Approval Queue</h2>
        <p className="mt-1 text-xs text-muted">
          Only pathways published by an MFA-verified faculty editor become visible to clinicians and automatically sync into RAG retrieval (`knowledge_chunks`).
        </p>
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
