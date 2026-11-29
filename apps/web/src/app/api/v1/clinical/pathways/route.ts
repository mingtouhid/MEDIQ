import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { PSYCHIATRY_PATHWAY_DIRECTORY } from "@/lib/clinical/shared";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const supabase = await createClient();
  if (!supabase || viewer?.mode !== "signed-in") {
    return apiOk({ directory: PSYCHIATRY_PATHWAY_DIRECTORY, published: [] });
  }

  const { data, error } = await supabase
    .from("clinical_pathways")
    .select("id, slug, title, summary, severity_tier, current_version, published_at, next_review_at, linked_icd_entities")
    .eq("status", "published")
    .order("title", { ascending: true });

  if (error) return apiError("internal_error", "Could not load pathways.", 500);
  return apiOk({ directory: PSYCHIATRY_PATHWAY_DIRECTORY, published: data ?? [] });
}
