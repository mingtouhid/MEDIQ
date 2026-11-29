import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/knowledge/topics/[slug]">) {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const { slug } = await ctx.params;
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return apiError("validation_error", "Invalid topic slug.", 400);
  }

  const supabase = await createClient();
  if (!supabase || viewer?.mode !== "signed-in") {
    return apiError("not_found", "Topic not found.", 404);
  }

  const { data: topic } = await supabase
    .from("topics")
    .select("id, slug, title, summary, status, current_version, approved_at, published_at, next_review_at, linked_icd_entities, content_categories(slug, name)")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (!topic) return apiError("not_found", "Published topic not found.", 404);

  const modeParam = request.nextUrl.searchParams.get("mode");
  const modeFilter = modeParam === "clinical" || modeParam === "academic" ? modeParam : null;

  let secQuery = supabase
    .from("topic_sections")
    .select("id, mode, section_key, title, body_markdown, sort_order")
    .eq("topic_id", topic.id)
    .order("sort_order", { ascending: true });
  if (modeFilter) secQuery = secQuery.eq("mode", modeFilter);

  const [{ data: sections }, { data: references }] = await Promise.all([
    secQuery,
    supabase
      .from("topic_references")
      .select("citation_note, section_key, clinical_references(id, title, publisher, source_type, publication_year, identifier, canonical_url, licence, evidence_level)")
      .eq("topic_id", topic.id),
  ]);

  return apiOk({
    topic,
    sections: sections ?? [],
    references: references ?? [],
  });
}
