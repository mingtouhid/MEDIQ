import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const { slug } = await context.params;
  const { data, error } = await supabase
    .from("clinical_pathways")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error) return apiError("internal_error", "Could not load pathway.", 500);
  if (!data) return apiError("not_found", "Published pathway not found or awaiting specialist approval.", 404);

  return apiOk({ pathway: data });
}
