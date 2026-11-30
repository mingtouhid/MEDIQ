import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deidentifyPayload } from "./deidentify";
import { callModelProvider, extractJsonFromText, hasConfiguredProviderSecret } from "./providers";
import { aiVivaTurnOutputSchema, planModelRouting, type RegistryModelRow } from "./schemas";
import { z } from "zod";

export type VivaTurnEvaluationResult = {
  runId: string;
  sourceMode: "ai_gateway" | "curated_rubric_fallback";
  modelUsed: string | null;
  output: z.infer<typeof aiVivaTurnOutputSchema>;
  notice: string;
};

/**
 * Curated deterministic fallback evaluator when no external LLM key is configured on host.
 * Matches explicit curated key concepts from the station without fabricating AI feedback.
 */
function deterministicCuratedRubricEval(params: {
  answer: string;
  modelPoints: string[];
  turnNumber: number;
  requestHint: boolean;
  completeSession: boolean;
}): z.infer<typeof aiVivaTurnOutputSchema> {
  const lower = params.answer.toLowerCase();
  const matched = params.modelPoints.filter((pt) => {
    const words = pt
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 5)
      .slice(0, 4);
    return words.some((w) => lower.includes(w));
  });

  const missed = params.modelPoints.filter((pt) => !matched.includes(pt));
  const wordCount = params.answer.trim().split(/\s+/).filter(Boolean).length;
  const coverage = params.modelPoints.length > 0 ? matched.length / params.modelPoints.length : 0.5;
  const base = Math.max(1, Math.min(5, Math.round(1 + coverage * 4)));
  const org = wordCount >= 40 ? Math.min(5, Math.max(base, 3)) : Math.max(1, Math.min(base, 3));

  const feedback = [
    `Curated checkpoint match (${matched.length}/${params.modelPoints.length} key concepts addressed).`,
    matched.length > 0 ? `Covered: ${matched.slice(0, 3).join("; ")}.` : "Key core points not yet articulated.",
    missed.length > 0 ? `Review missing points: ${missed.slice(0, 3).join("; ")}.` : "All core checklist anchors mentioned.",
  ].join(" ");

  const followUp =
    params.completeSession || params.turnNumber >= 4
      ? "Session complete — review the 7-dimension summary and missing concept anchors."
      : missed[0]
        ? `Follow-up examiner probe: Could you elaborate clinically on "${missed[0]}" and what immediate safety step it entails?`
        : "Follow-up examiner probe: How would you adapt this management plan if the patient had acute renal impairment or pregnancy?";

  return {
    examiner_feedback: feedback,
    follow_up_question: followUp,
    difficulty_adjustment: coverage >= 0.7 ? "increase" : coverage < 0.35 ? "step_back" : "maintain",
    hint: params.requestHint && missed[0] ? `Hint focus: consider ${missed[0]}.` : null,
    rubric_scores: {
      factual_accuracy: base,
      clinical_reasoning: base,
      diagnostic_formulation: base,
      management: base,
      completeness: Math.max(1, Math.min(5, Math.round(coverage * 5) || 1)),
      communication: org,
      organisation: org,
    },
    recommended_revision_topics: missed.slice(0, 3),
    session_complete: params.completeSession || params.turnNumber >= 4,
  };
}

/**
 * Evaluates a postgraduate Psychiatry Viva / OSCE / Short-Case turn strictly through
 * the central `mediq-intelligence` gateway (`CLAUDE.md` rule 7).
 */
export async function evaluateVivaTurn(params: {
  supabase: SupabaseClient;
  userId: string;
  session: {
    id: string;
    mode: string;
    category_slug: string;
    title: string;
    scenario_prompt: string;
    model_points: string[];
  };
  historyTurns: Array<{ speaker: string; content: string }>;
  candidateAnswer: string;
  requestHint: boolean;
  completeSession: boolean;
}): Promise<VivaTurnEvaluationResult> {
  const { sanitized } = deidentifyPayload({
    scenario: params.session.scenario_prompt,
    answer: params.candidateAnswer,
    history: params.historyTurns.slice(-6),
  });

  const [{ data: modelRows }, { data: promptRow }] = await Promise.all([
    params.supabase.from("model_registry").select("*").eq("is_enabled", true),
    params.supabase
      .from("prompt_versions")
      .select("id, system_prompt")
      .eq("workflow", "viva_examine")
      .eq("status", "active")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const route = planModelRouting({
    models: (modelRows ?? []) as RegistryModelRow[],
    workflow: "viva_examine",
    riskLevel: "low",
    hasConfiguredSecret: hasConfiguredProviderSecret,
  });

  const turnNumber = params.historyTurns.filter((t) => t.speaker === "candidate").length + 1;

  const persistRun = async (opts: {
    model: RegistryModelRow | null;
    status: "succeeded" | "deterministic_only" | "provider_unavailable" | "validation_failed";
    inTokens: number;
    outTokens: number;
    latencyMs: number;
  }) => {
    const cost = opts.model
      ? Number(
          (
            (opts.inTokens / 1_000_000) * Number(opts.model.input_cost_per_1m || 0) +
            (opts.outTokens / 1_000_000) * Number(opts.model.output_cost_per_1m || 0)
          ).toFixed(6),
        )
      : 0;

    const { data: runRow } = await params.supabase
      .from("ai_runs")
      .insert({
        owner_id: params.userId,
        workflow: "viva_examine",
        intent: `${params.session.mode}_turn`,
        risk_level: "low",
        model_registry_id: opts.model?.id ?? null,
        prompt_version_id: promptRow?.id ?? null,
        input_tokens: opts.inTokens,
        output_tokens: opts.outTokens,
        estimated_cost_usd: cost,
        latency_ms: opts.latencyMs,
        status: opts.status,
      })
      .select("id")
      .single();

    return runRow?.id ?? crypto.randomUUID();
  };

  if (!route.ok) {
    const fallbackOut = deterministicCuratedRubricEval({
      answer: sanitized.answer,
      modelPoints: params.session.model_points,
      turnNumber,
      requestHint: params.requestHint,
      completeSession: params.completeSession,
    });
    const runId = await persistRun({
      model: null,
      status: "deterministic_only",
      inTokens: 0,
      outTokens: 0,
      latencyMs: 0,
    });
    return {
      runId,
      sourceMode: "curated_rubric_fallback",
      modelUsed: null,
      output: fallbackOut,
      notice:
        "Evaluated against curated station checkpoints (no live external LLM API key configured on server). Practice feedback only, never a formal exam result.",
    };
  }

  const systemPrompt =
    promptRow?.system_prompt ??
    "Evaluate postgraduate Psychiatry viva turn across 7 dimensions (1..5) and emit strict JSON.";
  const userPrompt = JSON.stringify({
    mode: params.session.mode,
    station_title: params.session.title,
    scenario: sanitized.scenario,
    curated_key_points: params.session.model_points,
    recent_turns: sanitized.history,
    latest_candidate_answer: sanitized.answer,
    turn_number: turnNumber,
    hint_requested: params.requestHint,
    closing_session_requested: params.completeSession,
    required_json_schema: {
      examiner_feedback: "string",
      follow_up_question: "string",
      difficulty_adjustment: "increase | maintain | step_back",
      hint: "string | null",
      rubric_scores: {
        factual_accuracy: "1..5",
        clinical_reasoning: "1..5",
        diagnostic_formulation: "1..5",
        management: "1..5",
        completeness: "1..5",
        communication: "1..5",
        organisation: "1..5",
      },
      recommended_revision_topics: "string[]",
      session_complete: "boolean",
    },
  });

  try {
    const res = await callModelProvider({ model: route.primary, systemPrompt, userPrompt, maxOutputTokens: 1600 });
    const parsed = aiVivaTurnOutputSchema.parse(extractJsonFromText(res.rawText));
    const runId = await persistRun({
      model: route.primary,
      status: "succeeded",
      inTokens: res.inputTokens,
      outTokens: res.outputTokens,
      latencyMs: res.latencyMs,
    });
    return {
      runId,
      sourceMode: "ai_gateway",
      modelUsed: route.primary.display_name,
      output: parsed,
      notice: `Adaptive feedback generated via ${route.primary.display_name}. Practice feedback only, never a formal examination result.`,
    };
  } catch {
    const fallbackOut = deterministicCuratedRubricEval({
      answer: sanitized.answer,
      modelPoints: params.session.model_points,
      turnNumber,
      requestHint: params.requestHint,
      completeSession: params.completeSession,
    });
    const runId = await persistRun({
      model: route.primary,
      status: "validation_failed",
      inTokens: 0,
      outTokens: 0,
      latencyMs: 0,
    });
    return {
      runId,
      sourceMode: "curated_rubric_fallback",
      modelUsed: null,
      output: fallbackOut,
      notice: "Model response failed validation; fell back safely to curated rubric checkpoint matching.",
    };
  }
}
