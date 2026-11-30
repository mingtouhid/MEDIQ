import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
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
    return apiOk({ tools: [], sessions: [] });
  }

  const [{ data: tools }, { data: sessions }] = await Promise.all([
    supabase.from("clinical_tools").select("*").eq("is_active", true).order("sort_order"),
    supabase
      .from("scale_sessions")
      .select("id, case_id, tool_slug, title, raw_score, max_score, severity_band, interpretation, assessed_at")
      .order("assessed_at", { ascending: false })
      .limit(30),
  ]);

  return apiOk({ tools: tools ?? [], sessions: sessions ?? [] });
}
