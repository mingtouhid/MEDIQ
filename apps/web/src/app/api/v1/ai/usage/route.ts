import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const [{ data: runs }, { data: usage }] = await Promise.all([
    supabase
      .from("ai_runs")
      .select("id, workflow, risk_level, model_registry_id, status, redactions_applied, verified_citations, stripped_citations, input_tokens, output_tokens, estimated_cost_usd, latency_ms, created_at")
      .eq("owner_id", viewer.id)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("usage_records")
      .select("input_tokens, output_tokens, estimated_cost_usd")
      .eq("owner_id", viewer.id)
      .limit(200),
  ]);

  const totals = (usage ?? []).reduce(
    (acc, r) => ({
      inputTokens: acc.inputTokens + (r.input_tokens ?? 0),
      outputTokens: acc.outputTokens + (r.output_tokens ?? 0),
      estimatedCostUsd: Number((acc.estimatedCostUsd + Number(r.estimated_cost_usd ?? 0)).toFixed(6)),
    }),
    { inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 },
  );

  return apiOk({ totals, recentRuns: runs ?? [] });
}
