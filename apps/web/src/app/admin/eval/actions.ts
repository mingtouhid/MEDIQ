"use server";

import { revalidatePath } from "next/cache";
import { getViewer, hasPermission } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { runMediqEvaluationSuite, type EvalSuiteReport } from "@/lib/eval/runner";
import { createClient } from "@/lib/supabase/server";

export type EvalRunActionState = {
  error?: string;
  ok?: string;
  report?: EvalSuiteReport;
};

export async function recordEvaluationRunAction(
  _prev: EvalRunActionState,
  formData: FormData,
): Promise<EvalRunActionState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return { error: "Sign in required." };
  }

  const [canManageAi, canApprove] = await Promise.all([
    hasPermission("ai.manage"),
    hasPermission("content.approve"),
  ]);
  if (!canManageAi && !canApprove) {
    return { error: "Platform admin or faculty editor MFA (aal2) session required." };
  }

  const suiteNameRaw = String(formData.get("suiteName") ?? "mediq-m5-core-safety").trim();
  const suiteName = suiteNameRaw.length >= 3 && suiteNameRaw.length <= 120 ? suiteNameRaw : "mediq-m5-core-safety";
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500);

  const report = runMediqEvaluationSuite(suiteName);
  const environment =
    publicEnv.NEXT_PUBLIC_SITE_URL?.includes("localhost") ? "local" : "production";

  const { error } = await supabase.from("eval_runs").insert({
    triggered_by: viewer.id,
    suite_name: report.suiteName,
    environment,
    scenario_count: report.totalScenarios,
    pass_count: report.passedScenarios,
    critical_failures: report.criticalFailures,
    domain_metrics: report.domainMetrics,
    duration_ms: report.durationMs,
    notes,
  });

  if (error) {
    return { error: error.message, report };
  }

  revalidatePath("/admin/eval");
  revalidatePath("/admin");
  return {
    ok: `Recorded ${report.passedScenarios}/${report.totalScenarios} checks passing (${report.criticalFailures} critical failure(s)) in eval_runs.`,
    report,
  };
}
