import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }
  const supabase = await createClient();
  if (!supabase || viewer?.mode !== "signed-in") {
    return apiOk({ questions: [] });
  }

  const qType = (request.nextUrl.searchParams.get("type") ?? "").trim();
  const catSlug = (request.nextUrl.searchParams.get("category") ?? "").trim();

  let catId: string | null = null;
  if (catSlug) {
    const { data: cat } = await supabase.from("content_categories").select("id").eq("slug", catSlug).maybeSingle();
    catId = cat?.id ?? null;
  }

  let req = supabase
    .from("questions")
    .select(
      "id, question_type, difficulty, stem, clinical_vignette, source_citation, content_categories(slug, name), question_options(id, option_label, option_text, sort_order)",
    )
    .eq("status", "published")
    .order("created_at", { ascending: true })
    .limit(50);

  if (qType) req = req.eq("question_type", qType);
  if (catId) req = req.eq("category_id", catId);

  const { data, error } = await req;
  if (error) return apiError("internal_error", "Could not load questions.", 500);
  return apiOk({ questions: data ?? [] });
}
