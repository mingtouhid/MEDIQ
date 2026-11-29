"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type EditorialActionState = { error?: string; ok?: string };

const createSchema = z.object({
  categoryId: z.uuid("Choose a valid Psychiatry category."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Slug may only contain lowercase letters, numbers and hyphens.")
    .min(2)
    .max(100),
  title: z.string().trim().min(2, "Title must be at least 2 characters.").max(160),
  summary: z.string().trim().min(10, "Summary must be at least 10 characters.").max(600),
});

const sectionSchema = z.object({
  topicId: z.uuid(),
  mode: z.enum(["clinical", "academic"]),
  sectionKey: z.string().trim().regex(/^[a-z0-9_-]+$/),
  title: z.string().trim().min(1).max(120),
  bodyMarkdown: z.string().trim().min(1, "Add section content.").max(30000),
  sortOrder: z.coerce.number().int().min(0).max(100),
});

const referenceSchema = z.object({
  topicId: z.uuid(),
  title: z.string().trim().min(2, "Add source title.").max(300),
  publisher: z.string().trim().min(2, "Add publisher or organisation.").max(160),
  sourceType: z.enum(["guideline", "review", "textbook", "primary_study", "official_classification", "monograph"]),
  publicationYear: z.coerce.number().int().min(1900).max(2100).optional(),
  identifier: z.string().trim().max(200).optional(),
  canonicalUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\//i.test(v), "URL must start with http:// or https://")
    .optional(),
  licence: z.string().trim().min(2).max(160),
  citationNote: z.string().trim().max(300).optional(),
});

async function requireEditorPermission(perm: "content.edit" | "content.approve") {
  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in" || viewer.aal !== "aal2") {
    return { error: "MFA verification (aal2) is required." } as const;
  }
  if (!(await hasPermission(perm))) {
    return { error: "You lack the required editorial permission." } as const;
  }
  const supabase = await createClient();
  if (!supabase) return { error: "Database unavailable." } as const;
  return { supabase } as const;
}

export async function createTopicDraft(_: EditorialActionState, form: FormData): Promise<EditorialActionState> {
  const parsed = createSchema.safeParse({
    categoryId: form.get("categoryId"),
    slug: form.get("slug"),
    title: form.get("title"),
    summary: form.get("summary"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const gate = await requireEditorPermission("content.edit");
  if ("error" in gate) return { error: gate.error };

  const { error } = await gate.supabase.rpc("editor_create_topic", {
    p_category_id: parsed.data.categoryId,
    p_slug: parsed.data.slug,
    p_title: parsed.data.title,
    p_summary: parsed.data.summary,
  });
  if (error) return { error: "Could not create draft (check that the slug is unique)." };

  revalidatePath("/admin/content");
  return { ok: "Draft topic created." };
}

export async function saveTopicSection(_: EditorialActionState, form: FormData): Promise<EditorialActionState> {
  const parsed = sectionSchema.safeParse({
    topicId: form.get("topicId"),
    mode: form.get("mode"),
    sectionKey: form.get("sectionKey"),
    title: form.get("title"),
    bodyMarkdown: form.get("bodyMarkdown"),
    sortOrder: form.get("sortOrder") ?? 0,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const gate = await requireEditorPermission("content.edit");
  if ("error" in gate) return { error: gate.error };

  const { error } = await gate.supabase.from("topic_sections").upsert(
    {
      topic_id: parsed.data.topicId,
      mode: parsed.data.mode,
      section_key: parsed.data.sectionKey,
      title: parsed.data.title,
      body_markdown: parsed.data.bodyMarkdown,
      sort_order: parsed.data.sortOrder,
    },
    { onConflict: "topic_id,mode,section_key" },
  );
  if (error) return { error: "Sections can only be edited while a topic is in draft or submitted state." };

  revalidatePath("/admin/content");
  return { ok: "Section saved." };
}

export async function attachTopicReference(_: EditorialActionState, form: FormData): Promise<EditorialActionState> {
  const parsed = referenceSchema.safeParse({
    topicId: form.get("topicId"),
    title: form.get("title"),
    publisher: form.get("publisher"),
    sourceType: form.get("sourceType"),
    publicationYear: form.get("publicationYear") || undefined,
    identifier: form.get("identifier") || undefined,
    canonicalUrl: form.get("canonicalUrl") || undefined,
    licence: form.get("licence") || "Verify publisher terms",
    citationNote: form.get("citationNote") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const gate = await requireEditorPermission("content.edit");
  if ("error" in gate) return { error: gate.error };

  const { data: refRow, error: refErr } = await gate.supabase
    .from("clinical_references")
    .insert({
      title: parsed.data.title,
      publisher: parsed.data.publisher,
      source_type: parsed.data.sourceType,
      publication_year: parsed.data.publicationYear ?? null,
      identifier: parsed.data.identifier ?? null,
      canonical_url: parsed.data.canonicalUrl ?? null,
      licence: parsed.data.licence,
    })
    .select("id")
    .single();

  if (refErr || !refRow) return { error: "Could not create reference record." };

  const { error: linkErr } = await gate.supabase.from("topic_references").insert({
    topic_id: parsed.data.topicId,
    reference_id: refRow.id,
    citation_note: parsed.data.citationNote ?? null,
  });
  if (linkErr) return { error: "References can only be attached to draft or submitted topics." };

  revalidatePath("/admin/content");
  return { ok: "Reference attached." };
}

export async function submitTopicForReview(_: EditorialActionState, form: FormData): Promise<EditorialActionState> {
  const topicId = z.uuid().safeParse(form.get("topicId"));
  const note = z.string().max(1000).optional().safeParse(form.get("note") || undefined);
  if (!topicId.success) return { error: "Invalid topic id." };

  const gate = await requireEditorPermission("content.edit");
  if ("error" in gate) return { error: gate.error };

  const { error } = await gate.supabase.rpc("editor_submit_topic", {
    p_topic_id: topicId.data,
    p_note: note.success ? (note.data ?? null) : null,
  });
  if (error) return { error: "Attach at least one clinical section and one verified reference before submitting." };

  revalidatePath("/admin/content");
  return { ok: "Submitted for editorial review." };
}

export async function reviewTopicDecision(_: EditorialActionState, form: FormData): Promise<EditorialActionState> {
  const topicId = z.uuid().safeParse(form.get("topicId"));
  const decision = z.enum(["draft", "approved", "published", "archived"]).safeParse(form.get("decision"));
  const note = z.string().max(1000).optional().safeParse(form.get("note") || undefined);
  if (!topicId.success || !decision.success) return { error: "Invalid review action." };

  const gate = await requireEditorPermission("content.approve");
  if ("error" in gate) return { error: gate.error };

  const { error } = await gate.supabase.rpc("editor_review_topic", {
    p_topic_id: topicId.data,
    p_to_status: decision.data,
    p_note: note.success ? (note.data ?? null) : null,
  });
  if (error) return { error: "Review transition failed. Ensure the topic is submitted with sections and references." };

  revalidatePath("/admin/content");
  revalidatePath("/app/knowledge");
  return { ok: `Topic marked ${decision.data}.` };
}

export async function reopenTopicForRevision(_: EditorialActionState, form: FormData): Promise<EditorialActionState> {
  const topicId = z.uuid().safeParse(form.get("topicId"));
  const note = z.string().max(1000).optional().safeParse(form.get("note") || undefined);
  if (!topicId.success) return { error: "Invalid topic id." };

  const gate = await requireEditorPermission("content.edit");
  if ("error" in gate) return { error: gate.error };

  const { data, error } = await gate.supabase.rpc("editor_reopen_topic", {
    p_topic_id: topicId.data,
    p_note: note.success ? (note.data ?? null) : null,
  });
  if (error) return { error: "Could not reopen topic for revision." };

  revalidatePath("/admin/content");
  return { ok: `Reopened as draft v${data}.` };
}

const icdLinksSchema = z.object({
  topicId: z.uuid(),
  rawLinks: z.string().max(2000),
});

export async function saveTopicIcdLinks(_: EditorialActionState, form: FormData): Promise<EditorialActionState> {
  const parsed = icdLinksSchema.safeParse({
    topicId: form.get("topicId"),
    rawLinks: form.get("rawLinks") ?? "",
  });
  if (!parsed.success) return { error: "Invalid ICD link data." };

  const gate = await requireEditorPermission("content.edit");
  if ("error" in gate) return { error: gate.error };

  const lines = parsed.data.rawLinks
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const entities: { key?: string; code?: string; title: string }[] = [];
  for (const line of lines.slice(0, 20)) {
    const [keyOrCode, codeOrTitle, maybeTitle] = line.split("|").map((s) => s.trim());
    if (maybeTitle) {
      if (!/^\d{1,12}(\/(unspecified|other))?$/.test(keyOrCode)) {
        return { error: `Invalid WHO entity key: ${keyOrCode}` };
      }
      entities.push({ key: keyOrCode, code: codeOrTitle || undefined, title: maybeTitle });
    } else if (codeOrTitle) {
      if (/^\d{1,12}(\/(unspecified|other))?$/.test(keyOrCode)) {
        entities.push({ key: keyOrCode, title: codeOrTitle });
      } else {
        entities.push({ code: keyOrCode, title: codeOrTitle });
      }
    } else {
      return { error: "Use format: entityKey | code | title (one per line)." };
    }
  }

  const { error } = await gate.supabase.rpc("editor_set_topic_icd", {
    p_topic_id: parsed.data.topicId,
    p_linked_icd: entities,
  });
  if (error) return { error: "Linked ICD entities can only be edited on draft or submitted topics." };

  revalidatePath("/admin/content");
  return { ok: `Saved ${entities.length} ICD-11 link(s).` };
}
