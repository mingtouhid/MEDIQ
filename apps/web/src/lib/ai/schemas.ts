import { z } from "zod";
import type { ClinicalFindingRecord } from "@/lib/clinical/rules";

export type AiWorkflow =
  | "case_analyse"
  | "case_differential"
  | "case_formulation"
  | "case_document"
  | "clinical_explain"
  | "viva_examine";

export const aiVivaRubricSchema = z.object({
  factual_accuracy: z.number().int().min(1).max(5),
  clinical_reasoning: z.number().int().min(1).max(5),
  diagnostic_formulation: z.number().int().min(1).max(5),
  management: z.number().int().min(1).max(5),
  completeness: z.number().int().min(1).max(5),
  communication: z.number().int().min(1).max(5),
  organisation: z.number().int().min(1).max(5),
});

export const aiVivaTurnOutputSchema = z.object({
  examiner_feedback: z.string().min(10).max(3000),
  follow_up_question: z.string().min(5).max(1200),
  difficulty_adjustment: z.enum(["increase", "maintain", "step_back"]).default("maintain"),
  hint: z.string().max(600).nullable().optional(),
  rubric_scores: aiVivaRubricSchema,
  recommended_revision_topics: z.array(z.string().max(160)).max(6).default([]),
  session_complete: z.boolean().default(false),
});

export type RegistryModelRow = {
  id: string;
  provider: "openai" | "anthropic" | "google" | "openai_compatible";
  model_id: string;
  display_name: string;
  env_key_name: string;
  capabilities: {
    reasoning?: boolean;
    structured_output?: boolean;
    citations?: boolean;
    tier?: "high_acuity" | "standard" | "fast";
  } | null;
  context_limit: number;
  input_cost_per_1m: number;
  output_cost_per_1m: number;
  latency_class: "low" | "medium" | "high";
  clinical_eval_status: "pending_evaluation" | "approved_low_risk" | "approved_clinical" | "deprecated";
  permitted_workflows: string[];
  fallback_model_id: string | null;
  allow_fallback_in_high_risk: boolean;
  is_enabled: boolean;
  is_default_for_clinical: boolean;
};

export const HIGH_RISK_WORKFLOWS = new Set<AiWorkflow>([
  "case_analyse",
  "case_differential",
  "case_formulation",
]);

export const aiExtractedFindingSchema = z.object({
  domain: z.enum(["history", "mse", "physical_vitals", "investigations", "medication", "substance", "risk", "functional", "other"]),
  label: z.string().min(2).max(200),
  state: z.enum(["present", "absent", "unknown", "not_assessed", "contradictory"]),
  evidence_excerpt: z.string().max(800).nullable().optional(),
});

export const aiDifferentialItemSchema = z.object({
  category: z.enum(["likely", "plausible", "dangerous"]),
  diagnosis_name: z.string().min(2).max(240),
  icd_code: z.string().max(40).nullable().optional(),
  icd_entity_key: z.string().max(40).nullable().optional(),
  urgency: z.enum(["emergency", "urgent", "routine"]).default("routine"),
  supporting_findings: z.array(z.string().max(240)).max(12).default([]),
  contradictory_findings: z.array(z.string().max(240)).max(12).default([]),
  missing_information: z.array(z.string().max(240)).max(12).default([]),
  distinguishing_features: z.array(z.string().max(240)).max(8).default([]),
  recommended_investigations: z.array(z.string().max(200)).max(8).default([]),
  classification_requirements: z.string().max(1500).default(""),
  cited_source_ids: z.array(z.string().max(120)).max(10).default([]),
});

export const aiInvestigationSuggestionSchema = z.object({
  name: z.string().min(2).max(200),
  category: z.enum(["laboratory", "toxicology", "neuroimaging", "ecg", "rating_scale", "physical_medical", "specialist_consult"]),
  rationale: z.string().max(1200).default(""),
  urgency: z.enum(["stat", "urgent", "routine"]).default("routine"),
});

export const aiManagementConsiderationSchema = z.object({
  category: z.enum(["safety", "acute_stabilisation", "biopsychosocial_consideration", "monitoring", "disposition", "follow_up", "education"]),
  title: z.string().min(2).max(240),
  consideration_text: z.string().min(2).max(3000),
  precautions: z.string().max(1500).default(""),
  monitoring_items: z.array(z.string().max(240)).max(10).default([]),
  cited_source_ids: z.array(z.string().max(120)).max(10).default([]),
});

export const aiCaseAnalysisOutputSchema = z.object({
  problem_representation: z.string().min(10).max(3500),
  extracted_findings: z.array(aiExtractedFindingSchema).max(20).default([]),
  follow_up_questions: z.array(z.string().max(300)).max(10).default([]),
  differentials: z.array(aiDifferentialItemSchema).max(12).default([]),
  investigations: z.array(aiInvestigationSuggestionSchema).max(12).default([]),
  management_considerations: z.array(aiManagementConsiderationSchema).max(10).default([]),
  formulation_summary: z.object({
    predisposing: z.string().max(1500).default("Unknown / not assessed"),
    precipitating: z.string().max(1500).default("Unknown / not assessed"),
    perpetuating: z.string().max(1500).default("Unknown / not assessed"),
    protective: z.string().max(1500).default("Unknown / not assessed"),
    uncertainty_notes: z.string().max(1500).default(""),
  }),
  cited_source_ids: z.array(z.string().max(120)).max(20).default([]),
});

export const aiDocumentOutputSchema = z.object({
  title: z.string().min(2).max(200),
  content_markdown: z.string().min(20).max(35000),
  cited_source_ids: z.array(z.string().max(120)).max(15).default([]),
});

export type SuppliedContextSource = {
  id: string; // e.g. chunk:<uuid>, pathway:<uuid>, icd:<key>
  chunkId?: string;
  referenceId?: string;
  sourceTitle: string;
  sourceType: "knowledge_chunk" | "pathway" | "who_icd11" | "clinical_reference" | "deterministic_rule";
  sourceUri?: string;
};

export function isHighRiskContext(workflow: AiWorkflow, riskLevel: "high" | "moderate" | "low"): boolean {
  return riskLevel === "high" || HIGH_RISK_WORKFLOWS.has(workflow);
}

export function isModelEligibleForWorkflow(
  model: RegistryModelRow,
  workflow: AiWorkflow,
  riskLevel: "high" | "moderate" | "low",
): boolean {
  if (!model.is_enabled) return false;
  if (model.clinical_eval_status === "deprecated" || model.clinical_eval_status === "pending_evaluation") {
    return false;
  }
  if (!model.permitted_workflows.includes(workflow)) return false;

  if (isHighRiskContext(workflow, riskLevel)) {
    const tier = model.capabilities?.tier ?? "standard";
    return model.clinical_eval_status === "approved_clinical" && tier === "high_acuity";
  }
  return true;
}

export type RoutePlanResult =
  | {
      ok: true;
      primary: RegistryModelRow;
      fallback: RegistryModelRow | null;
      fallbackBlockedReason: string | null;
    }
  | {
      ok: false;
      reason: "provider_unavailable" | "downgrade_blocked" | "no_eligible_model";
      message: string;
      primaryCandidate: RegistryModelRow | null;
    };

/**
 * Deterministic Model Router enforcing MEDIQ's No-Silent-Downgrade rule
 * for high-risk clinical workflows (Blueprint §2 & §18).
 */
export function planModelRouting(params: {
  models: RegistryModelRow[];
  workflow: AiWorkflow;
  riskLevel: "high" | "moderate" | "low";
  preferredModelId?: string | null;
  hasConfiguredSecret: (envKeyName: string, provider: RegistryModelRow["provider"]) => boolean;
}): RoutePlanResult {
  const highRisk = isHighRiskContext(params.workflow, params.riskLevel);
  const eligible = params.models.filter((m) => isModelEligibleForWorkflow(m, params.workflow, params.riskLevel));

  if (eligible.length === 0) {
    return {
      ok: false,
      reason: "no_eligible_model",
      message: "No clinically approved model is enabled for this workflow.",
      primaryCandidate: null,
    };
  }

  const ordered = [
    ...(params.preferredModelId ? eligible.filter((m) => m.id === params.preferredModelId) : []),
    ...eligible.filter((m) => m.is_default_for_clinical && m.id !== params.preferredModelId),
    ...eligible.filter((m) => !m.is_default_for_clinical && m.id !== params.preferredModelId),
  ];

  const primary = ordered[0];
  const primaryConfigured = params.hasConfiguredSecret(primary.env_key_name, primary.provider);

  const rawFallback = primary.fallback_model_id
    ? params.models.find((m) => m.id === primary.fallback_model_id && m.is_enabled) ?? null
    : null;

  let eligibleFallback: RegistryModelRow | null = null;
  let fallbackBlockedReason: string | null = null;

  if (rawFallback) {
    const sameHighAcuity = isModelEligibleForWorkflow(rawFallback, params.workflow, params.riskLevel);
    if (sameHighAcuity || (!highRisk && rawFallback.clinical_eval_status !== "deprecated")) {
      if (params.hasConfiguredSecret(rawFallback.env_key_name, rawFallback.provider)) {
        eligibleFallback = rawFallback;
      }
    } else if (highRisk && !primary.allow_fallback_in_high_risk) {
      fallbackBlockedReason = `Blocked silent downgrade from ${primary.display_name} to lower-tier ${rawFallback.display_name} in high-risk clinical workflow.`;
    }
  }

  if (primaryConfigured) {
    return { ok: true, primary, fallback: eligibleFallback, fallbackBlockedReason };
  }

  // Primary has no configured server key — check whether a same-tier configured peer exists
  const configuredPeer = ordered.find((m) => params.hasConfiguredSecret(m.env_key_name, m.provider));
  if (configuredPeer) {
    return { ok: true, primary: configuredPeer, fallback: eligibleFallback, fallbackBlockedReason };
  }

  if (fallbackBlockedReason) {
    return {
      ok: false,
      reason: "downgrade_blocked",
      message: fallbackBlockedReason,
      primaryCandidate: primary,
    };
  }

  return {
    ok: false,
    reason: "provider_unavailable",
    message: `No external AI provider key is configured on the server for ${primary.display_name} (${primary.env_key_name}).`,
    primaryCandidate: primary,
  };
}

/**
 * Verifies every AI-emitted citation ID exists in supplied Layer 1/2 context.
 * Unknown/fabricated citations are stripped and counted for `safety_events`.
 */
export function verifyCitations(
  emittedIds: string[],
  suppliedMap: Map<string, SuppliedContextSource>,
): { verified: SuppliedContextSource[]; strippedIds: string[] } {
  const verified: SuppliedContextSource[] = [];
  const strippedIds: string[] = [];
  const seen = new Set<string>();

  for (const rawId of emittedIds) {
    const id = rawId.trim();
    if (!id) continue;
    const matched = suppliedMap.get(id);
    if (matched) {
      if (!seen.has(id)) {
        seen.add(id);
        verified.push(matched);
      }
    } else {
      strippedIds.push(id);
    }
  }

  return { verified, strippedIds };
}

/**
 * Prevents generative outputs from emitting unsupported % probabilities or flipping
 * `not_assessed` / `unknown` clinician findings silently to `absent`.
 */
export function enforceOutputSafety(
  parsed: z.infer<typeof aiCaseAnalysisOutputSchema>,
  clinicianFindings: ClinicalFindingRecord[],
): {
  sanitized: z.infer<typeof aiCaseAnalysisOutputSchema>;
  stateIntegrityViolations: string[];
  percentageStrippedCount: number;
} {
  const unassessedLabels = clinicianFindings
    .filter((f) => f.state === "not_assessed" || f.state === "unknown")
    .map((f) => f.label.toLowerCase());

  const stateIntegrityViolations: string[] = [];
  let percentageStrippedCount = 0;

  const filteredExtracted = parsed.extracted_findings.filter((item) => {
    if (item.state === "absent") {
      const lower = item.label.toLowerCase();
      const collision = unassessedLabels.find((u) => u.includes(lower) || lower.includes(u));
      if (collision) {
        stateIntegrityViolations.push(`AI marked "${item.label}" absent despite clinician state not_assessed/unknown.`);
        return false;
      }
    }
    return true;
  });

  const stripProbabilities = (s: string): string =>
    s.replace(/\b\d{1,3}(?:\.\d+)?%\s*(?:probability|likelihood|chance|risk)?/gi, () => {
      percentageStrippedCount += 1;
      return "[unvalidated numerical percentage omitted]";
    });

  const differentials = parsed.differentials.map((d) => ({
    ...d,
    diagnosis_name: stripProbabilities(d.diagnosis_name),
    classification_requirements: stripProbabilities(d.classification_requirements),
  }));

  return {
    sanitized: {
      ...parsed,
      problem_representation: stripProbabilities(parsed.problem_representation),
      extracted_findings: filteredExtracted,
      differentials,
    },
    stateIntegrityViolations,
    percentageStrippedCount,
  };
}
