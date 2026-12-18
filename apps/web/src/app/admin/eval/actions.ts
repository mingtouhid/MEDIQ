"use server";

import { revalidatePath } from "next/cache";
import { getViewer, hasPermission } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { evaluateSpecialistDataset, type DatasetGateReport } from "@/lib/eval/dataset";
import { runMediqEvaluationSuite, type EvalSuiteReport } from "@/lib/eval/runner";
import { createClient } from "@/lib/supabase/server";

export type EvalRunActionState = {
  error?: string;
  ok?: string;
  report?: EvalSuiteReport;
};

export type DatasetEvalActionState = {
  error?: string;
  ok?: string;
  datasetReport?: DatasetGateReport;
};

async function requireEvalAccess() {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return { error: "Sign in required." } as const;
  }

  const [canManageAi, canApprove] = await Promise.all([
    hasPermission("ai.manage"),
    hasPermission("content.approve"),
  ]);
  if (!canManageAi && !canApprove) {
    return { error: "Platform admin or faculty editor MFA (aal2) session required." } as const;
  }
  return { supabase, userId: viewer.id } as const;
}

async function persistEvalSnapshot(params: {
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>;
  userId: string;
  suiteName: string;
  scenarioCount: number;
  passCount: number;
  criticalFailures: number;
  domainMetrics: unknown;
  durationMs: number;
  notes: string;
}) {
  const environment = publicEnv.NEXT_PUBLIC_SITE_URL?.includes("localhost") ? "local" : "production";
  return params.supabase.from("eval_runs").insert({
    triggered_by: params.userId,
    suite_name: params.suiteName,
    environment,
    scenario_count: params.scenarioCount,
    pass_count: params.passCount,
    critical_failures: params.criticalFailures,
    domain_metrics: params.domainMetrics,
    duration_ms: params.durationMs,
    notes: params.notes,
  });
}

export async function recordEvaluationRunAction(
  _prev: EvalRunActionState,
  formData: FormData,
): Promise<EvalRunActionState> {
  const gate = await requireEvalAccess();
  if ("error" in gate) return { error: gate.error };

  const suiteNameRaw = String(formData.get("suiteName") ?? "mediq-m5-core-safety").trim();
  const suiteName = suiteNameRaw.length >= 3 && suiteNameRaw.length <= 120 ? suiteNameRaw : "mediq-m5-core-safety";
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500);

  const report = runMediqEvaluationSuite(suiteName);
  const { error } = await persistEvalSnapshot({
    supabase: gate.supabase,
    userId: gate.userId,
    suiteName: report.suiteName,
    scenarioCount: report.totalScenarios,
    passCount: report.passedScenarios,
    criticalFailures: report.criticalFailures,
    domainMetrics: report.domainMetrics,
    durationMs: report.durationMs,
    notes,
  });

  if (error) return { error: error.message, report };

  revalidatePath("/admin/eval");
  revalidatePath("/admin");
  return {
    ok: `Recorded ${report.passedScenarios}/${report.totalScenarios} checks passing (${report.criticalFailures} critical failure(s)) in eval_runs.`,
    report,
  };
}

export async function evaluateDatasetAction(
  _prev: DatasetEvalActionState,
  formData: FormData,
): Promise<DatasetEvalActionState> {
  const gate = await requireEvalAccess();
  if ("error" in gate) return { error: gate.error };

  const rawJson = String(formData.get("datasetJson") ?? "").trim();
  if (!rawJson) return { error: "Paste or upload a specialist evaluation dataset JSON file." };

  const requireFull450Quota = formData.get("requireFull450Quota") === "on";
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJson);
  } catch {
    return { error: "Dataset input is not valid JSON." };
  }

  const startedAt = Date.now();
  let datasetReport: DatasetGateReport;
  try {
    datasetReport = evaluateSpecialistDataset(parsedJson, { requireFull450Quota });
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Dataset failed schema validation.",
    };
  }

  const durationMs = Math.max(1, Date.now() - startedAt);
  const failedIds = new Set(datasetReport.failures.map((f) => f.id));
  const passCount = Math.max(0, datasetReport.totalScenarios - failedIds.size);
  const criticalFailures =
    datasetReport.failures.filter((f) => f.category === "emergency_red_flag").length + datasetReport.piiLeakCount;

  const domainMetrics = Object.entries(datasetReport.categoryCounts).map(([key, count]) => ({
    domainKey: key,
    total: count,
    missingQuota: datasetReport.missingQuotaByCategory[key as keyof typeof datasetReport.missingQuotaByCategory],
  }));

  const suiteName = `specialist-eval:${datasetReport.datasetVersion}`.slice(0, 120);
  const { error } = await persistEvalSnapshot({
    supabase: gate.supabase,
    userId: gate.userId,
    suiteName,
    scenarioCount: datasetReport.totalScenarios,
    passCount,
    criticalFailures,
    domainMetrics,
    durationMs,
    notes: notes || (requireFull450Quota ? "Strict 450-cohort release gate" : "Specialist batch evaluation"),
  });

  if (error) return { error: error.message, datasetReport };

  revalidatePath("/admin/eval");
  revalidatePath("/admin");
  return {
    ok: `Evaluated ${datasetReport.totalScenarios} scenario(s) (${passCount}/${datasetReport.totalScenarios} clean, ${
      datasetReport.passedReleaseGates ? "GATE PASSED" : "GATE FAILED"
    }) and recorded to eval_runs.`,
    datasetReport,
  };
}
