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
  const { data: drug } = await supabase
    .from("drugs")
    .select("*")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (!drug) return apiError("not_found", "Published drug monograph not found.", 404);

  const [doses, interactions, contraindications, monitoring, references] = await Promise.all([
    supabase.from("drug_doses").select("*").eq("drug_id", drug.id).order("sort_order"),
    supabase.from("drug_interactions").select("*").or(`drug_a_slug.eq.${slug},drug_b_slug.eq.${slug}`),
    supabase.from("drug_contraindications").select("*").eq("drug_id", drug.id),
    supabase.from("drug_monitoring").select("*").eq("drug_id", drug.id),
    supabase.from("drug_references").select("*").eq("drug_id", drug.id),
  ]);

  return apiOk({
    drug,
    doses: doses.data ?? [],
    interactions: interactions.data ?? [],
    contraindications: contraindications.data ?? [],
    monitoring: monitoring.data ?? [],
    references: references.data ?? [],
  });
}
