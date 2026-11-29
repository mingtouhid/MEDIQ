import { notFound } from "next/navigation";
import { Card } from "@/components/ui/page-header";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { CategoryItem } from "@/lib/knowledge/taxonomy";
import { NewTopicForm, TopicEditorialCard, type EditorialTopic } from "./topic-editor";

export const metadata = { title: "Admin · Editorial content" };

export default async function AdminContentPage() {
  const viewer = await getViewer();
  const [canEdit, canApprove] = await Promise.all([hasPermission("content.edit"), hasPermission("content.approve")]);
  if (!viewer || viewer.mode !== "signed-in" || (!canEdit && !canApprove)) notFound();

  const supabase = await createClient();
  const [{ data: categories }, { data: topics }, { data: sections }, { data: refs }, { data: reviews }] = await Promise.all([
    supabase!.from("content_categories").select("id, slug, name").order("sort_order", { ascending: true }),
    supabase!.from("topics").select("id, slug, title, summary, status, current_version, category_id, linked_icd_entities").order("updated_at", { ascending: false }).limit(100),
    supabase!.from("topic_sections").select("topic_id, mode"),
    supabase!.from("topic_references").select("topic_id"),
    supabase!.from("content_reviews").select("topic_id, version, from_status, to_status, note, created_at").order("created_at", { ascending: false }).limit(200),
  ]);

  const catList = (categories ?? []) as CategoryItem[];
  const catNames = new Map<string, string>();
  for (const c of catList) if (c.id) catNames.set(c.id, c.name);

  const clinicalCounts = new Map<string, number>();
  const academicCounts = new Map<string, number>();
  for (const s of sections ?? []) {
    const map = s.mode === "academic" ? academicCounts : clinicalCounts;
    map.set(s.topic_id, (map.get(s.topic_id) ?? 0) + 1);
  }

  const refCounts = new Map<string, number>();
  for (const r of refs ?? []) {
    refCounts.set(r.topic_id, (refCounts.get(r.topic_id) ?? 0) + 1);
  }

  const reviewsByTopic = new Map<string, EditorialTopic["reviews"]>();
  for (const rev of reviews ?? []) {
    const arr = reviewsByTopic.get(rev.topic_id) ?? [];
    arr.push(rev);
    reviewsByTopic.set(rev.topic_id, arr);
  }

  const editorialTopics: EditorialTopic[] = (topics ?? []).map((t) => ({
    id: t.id,
    slug: t.slug,
    title: t.title,
    summary: t.summary,
    status: t.status,
    current_version: t.current_version,
    categoryName: catNames.get(t.category_id) ?? "Psychiatry",
    clinicalCount: clinicalCounts.get(t.id) ?? 0,
    academicCount: academicCounts.get(t.id) ?? 0,
    referenceCount: refCounts.get(t.id) ?? 0,
    linkedIcd: Array.isArray(t.linked_icd_entities) ? (t.linked_icd_entities as EditorialTopic["linkedIcd"]) : [],
    reviews: reviewsByTopic.get(t.id) ?? [],
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      {canEdit && (
        <Card className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 text-base font-semibold">New knowledge topic</h2>
          <p className="mb-4 text-xs text-muted">Topics start as drafts and require clinical sections plus verified references before submission.</p>
          <NewTopicForm categories={catList} />
        </Card>
      )}
      <div className="space-y-3">
        {editorialTopics.length === 0 ? (
          <Card className="py-12 text-center text-sm text-muted">
            No topics in the editorial queue yet. Create a draft to start authoring reviewed Psychiatry content.
          </Card>
        ) : (
          editorialTopics.map((t) => (
            <TopicEditorialCard key={t.id} topic={t} canEdit={canEdit} canApprove={canApprove} />
          ))
        )}
      </div>
    </div>
  );
}
