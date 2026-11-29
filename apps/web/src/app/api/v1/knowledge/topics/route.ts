import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { PSYCHIATRY_CATEGORIES } from "@/lib/knowledge/taxonomy";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  const category = (request.nextUrl.searchParams.get("category") ?? "").trim();

  const supabase = await createClient();
  if (!supabase || viewer?.mode !== "signed-in") {
    return apiOk({ categories: PSYCHIATRY_CATEGORIES, topics: [] });
  }

  const { data: categories } = await supabase
    .from("content_categories")
    .select("id, slug, name")
    .order("sort_order", { ascending: true });

  const matchedCat = (categories ?? []).find((c) => c.slug === category);
  let req = supabase
    .from("topics")
    .select("id, slug, title, summary, current_version, published_at, next_review_at, content_categories(slug, name)")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(50);

  if (matchedCat?.id) req = req.eq("category_id", matchedCat.id);
  if (q.length >= 2) req = req.textSearch("search_vector", q, { type: "websearch", config: "english" });

  const { data: topics, error } = await req;
  if (error) return apiError("internal_error", "Could not load knowledge topics.", 500);

  return apiOk({ categories: categories ?? PSYCHIATRY_CATEGORIES, topics: topics ?? [] });
}
