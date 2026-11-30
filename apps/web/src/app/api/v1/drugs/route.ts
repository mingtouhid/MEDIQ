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
    return apiOk({ drugs: [] });
  }

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  const category = (request.nextUrl.searchParams.get("category") ?? "").trim();

  let req = supabase
    .from("drugs")
    .select("id, slug, generic_name, brand_names, category, drug_class, qt_risk, serotonergic_risk, anticholinergic_burden, next_review_at")
    .eq("status", "published")
    .order("generic_name", { ascending: true })
    .limit(100);

  if (category) req = req.eq("category", category);
  if (q.length >= 2) req = req.textSearch("search_vector", q, { type: "websearch", config: "english" });

  const { data, error } = await req;
  if (error) return apiError("internal_error", "Could not load drug monographs.", 500);
  return apiOk({ drugs: data ?? [] });
}
