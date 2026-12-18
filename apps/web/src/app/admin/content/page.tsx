import { notFound } from "next/navigation";
import { Card } from "@/components/ui/page-header";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { CategoryItem } from "@/lib/knowledge/taxonomy";
import {
  NewTopicForm,
  TopicEditorialCard,
  type EditorialReference,
  type EditorialSection,
  type EditorialTopic,
} from "./topic-editor";

export const metadata = { title: "Admin · Editorial content" };

type RawTopicRefRow = {
  topic_id: string;
  citation_note: string | null;
  section_key: string | null;
  clinical_references:
    | {
        title: string;
        publisher: string;
        source_type: string;
        publication_year: number | null;
        identifier: string | null;
        canonical_url: string | null;
        licence: string;
      }
    | Array<{
        title: string;
        publisher: string;
        source_type: string;
        publication_year: number | null;
        identifier: string | null;
        canonical_url: string | null;
        licence: string;
      }>
    | null;
};

export default async function AdminContentPage() {
  const viewer = await getViewer();
  const [canEdit, canApprove] = await Promise.all([hasPermission("content.edit"), hasPermission("content.approve")]);
  if (!viewer || viewer.mode !== "signed-in" || (!canEdit && !canApprove)) notFound();

  const supabase = await createClient();
  const [{ data: categories }, { data: topics }, { data: sections }, { data: refs }, { data: reviews }] = await Promise.all([
    supabase!.from("content_categories").select("id, slug, name").order("sort_order", { ascending: true }),
    supabase!
      .from("topics")
      .select("id, slug, title, summary, status, current_version, category_id, author_id, linked_icd_entities")
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase!
      .from("topic_sections")
      .select("topic_id, mode, section_key, title, body_markdown, sort_order")
      .order("sort_order", { ascending: true }),
    supabase!
      .from("topic_references")
      .select(
        "topic_id, citation_note, section_key, clinical_references(title, publisher, source_type, publication_year, identifier, canonical_url, licence)",
      ),
    supabase!
      .from("content_reviews")
      .select("topic_id, version, from_status, to_status, note, created_at")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const catList = (categories ?? []) as CategoryItem[];
  const catNames = new Map<string, string>();
  for (const c of catList) if (c.id) catNames.set(c.id, c.name);

  const sectionsByTopic = new Map<string, EditorialSection[]>();
  for (const s of (sections ?? []) as Array<EditorialSection & { topic_id: string }>) {
    const list = sectionsByTopic.get(s.topic_id) ?? [];
    list.push({
      mode: s.mode,
      section_key: s.section_key,
      title: s.title,
      body_markdown: s.body_markdown,
      sort_order: s.sort_order,
    });
    sectionsByTopic.set(s.topic_id, list);
  }

  const refsByTopic = new Map<string, EditorialReference[]>();
  for (const r of (refs ?? []) as RawTopicRefRow[]) {
    const refObj = Array.isArray(r.clinical_references) ? r.clinical_references[0] : r.clinical_references;
    if (!refObj) continue;
    const list = refsByTopic.get(r.topic_id) ?? [];
    list.push({
      ...refObj,
      citation_note: r.citation_note,
      section_key: r.section_key,
    });
    refsByTopic.set(r.topic_id, list);
  }

  const reviewsByTopic = new Map<string, EditorialTopic["reviews"]>();
  for (const rev of reviews ?? []) {
    const arr = reviewsByTopic.get(rev.topic_id) ?? [];
    arr.push(rev);
    reviewsByTopic.set(rev.topic_id, arr);
  }

  const editorialTopics: EditorialTopic[] = (topics ?? []).map((t) => {
    const topicSections = sectionsByTopic.get(t.id) ?? [];
    const topicRefs = refsByTopic.get(t.id) ?? [];
    return {
      id: t.id,
      slug: t.slug,
      title: t.title,
      summary: t.summary,
      status: t.status,
      current_version: t.current_version,
      categoryName: catNames.get(t.category_id) ?? "Psychiatry",
      isOwnDraft: Boolean(t.author_id && t.author_id === viewer.id),
      clinicalCount: topicSections.filter((s) => s.mode === "clinical").length,
      academicCount: topicSections.filter((s) => s.mode === "academic").length,
      referenceCount: topicRefs.length,
      sections: topicSections,
      references: topicRefs,
      linkedIcd: Array.isArray(t.linked_icd_entities) ? (t.linked_icd_entities as EditorialTopic["linkedIcd"]) : [],
      reviews: reviewsByTopic.get(t.id) ?? [],
    };
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      {canEdit && (
        <Card className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 text-base font-semibold">New knowledge topic</h2>
          <p className="mb-4 text-xs text-muted">
            Topics start as drafts and require clinical sections plus verified references before submission.
          </p>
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
