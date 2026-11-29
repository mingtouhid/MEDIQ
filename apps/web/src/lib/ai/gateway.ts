import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { evaluateClinicalRules, type ClinicalFindingRecord, type RuleEngineOutput } from "@/lib/clinical/rules";
import {
  buildStructuredDocumentDraft,
  type ClinicalDocType,
  type DraftDocInput,
  type StructuredIntake,
} from "@/lib/clinical/shared";
import { deidentifyPayload } from "./deidentify";
import { callModelProvider, extractJsonFromText, hasConfiguredProviderSecret, ProviderDispatchError } from "./providers";
import { retrieveClinicalContext, type RagRetrievalResult } from "./rag";
import {
  aiCaseAnalysisOutputSchema,
  aiDocumentOutputSchema,
  enforceOutputSafety,
  planModelRouting,
  verifyCitations,
  type AiWorkflow,
  type RegistryModelRow,
  type SuppliedContextSource,
} from "./schemas";
import { z } from "zod";

export type CaseRecordForGateway = {
  id: string;
  owner_id: string;
  specialty_slug: string;
  title: string;
  care_setting: string;
  age_band: string;
  sex_at_birth: string;
  chief_complaint: string;
  narrative: string;
  structured_intake: Partial<StructuredIntake> | null;
  problem_representation: string | null;
};

export type GatewayRunSummary = {
  runId: string;
  workflow: AiWorkflow;
  status: "succeeded" | "deterministic_only" | "provider_unavailable" | "downgrade_blocked" | "validation_failed";
  modelUsed: { id: string; displayName: string; provider: string; fallbackUsed: boolean } | null;
  riskLevel: "high" | "moderate" | "low";
  redactionsApplied: number;
  detectedIdentifierKinds: string[];
  rules: RuleEngineOutput;
  rag: {
    chunksCount: number;
    pathwaysCount: number;
    icdHits: RagRetrievalResult["icdHits"];
    chunks: RagRetrievalResult["chunks"];
    pathways: RagRetrievalResult["pathways"];
  };
  aiAnalysis?: z.infer<typeof aiCaseAnalysisOutputSchema>;
  aiDocument?: { title: string; content_markdown: string };
  verifiedCitations: SuppliedContextSource[];
  strippedCitationsCount: number;
  stateIntegrityViolations: string[];
  notice: string;
};

function computeEstimatedCostUsd(model: RegistryModelRow, inputTokens: number, outputTokens: number): number {
  const inCost = (inputTokens / 1_000_000) * Number(model.input_cost_per_1m || 0);
  const outCost = (outputTokens / 1_000_000) * Number(model.output_cost_per_1m || 0);
  return Number((inCost + outCost).toFixed(6));
}

async function logSafetyEvent(
  supabase: SupabaseClient,
  ownerId: string,
  runId: string | null,
  eventType:
    | "pii_redacted"
    | "high_risk_red_flag_detected"
    | "downgrade_blocked"
    | "unverified_citation_stripped"
    | "state_integrity_violation"
    | "validation_failed"
    | "provider_unavailable",
  severity: "info" | "medium" | "high" | "critical",
  redactedDetail: string,
) {
  await supabase.from("safety_events").insert({
    owner_id: ownerId,
    run_id: runId,
    event_type: eventType,
    severity,
    redacted_detail: redactedDetail.slice(0, 480),
  });
}

function buildCaseUserPrompt(params: {
  workflow: AiWorkflow;
  sanitizedCase: {
    title: string;
    care_setting: string;
    age_band: string;
    sex_at_birth: string;
    chief_complaint: string;
    narrative: string;
    structured_intake: Partial<StructuredIntake>;
  };
  findings: ClinicalFindingRecord[];
  rules: RuleEngineOutput;
  rag: RagRetrievalResult;
  docType?: ClinicalDocType;
}): string {
  const contextSources = Array.from(params.rag.suppliedSources.entries()).map(([id, src]) => ({
    source_id: id,
    title: src.sourceTitle,
    type: src.sourceType,
  }));

  const chunkSnippets = params.rag.chunks.map((c) => ({
    source_id: `chunk:${c.id}`,
    title: c.source_title,
    publisher: c.publisher,
    excerpt: c.chunk_text.slice(0, 900),
  }));

  const icdList = params.rag.icdHits
    .filter((h) => h.key)
    .map((h) => ({
      source_id: `icd:${h.key}`,
      key: h.key,
      code: h.code,
      title: h.title,
    }));

  const findingsPayload = params.findings.map((f) => ({
    domain: f.domain,
    label: f.label,
    state: f.state,
    evidence_excerpt: f.evidence_excerpt ?? null,
  }));

  const base = {
    workflow: params.workflow,
    clinical_case_deidentified: params.sanitizedCase,
    recorded_findings_with_states: findingsPayload,
    layer1_deterministic_red_flags: params.rules.alerts.map((a) => ({
      code: a.code,
      title: a.title,
      severity: a.severity,
      pathway: a.pathwaySlug,
      rationale: a.rationale,
    })),
    layer1_missing_assessments: params.rules.missingAssessments,
    supplied_rag_sources: chunkSnippets,
    supplied_who_icd11_candidates: icdList,
    valid_cited_source_ids: contextSources.map((s) => s.source_id),
  };

  if (params.workflow === "case_document") {
    return [
      `Draft an editable clinical document of doc_type="${params.docType ?? "admission_assessment"}" marked clearly as DRAFT FOR CLINICIAN REVIEW.`,
      `Return JSON matching schema: { "title": string, "content_markdown": string, "cited_source_ids": string[] }.`,
      `Never invent measurements, lab results or history not present in clinical_case_deidentified or recorded_findings_with_states. State unassessed domains explicitly as "Not assessed".`,
      JSON.stringify(base),
    ].join("\n\n");
  }

  return [
    `Produce JSON matching schema: {`,
    `  "problem_representation": string,`,
    `  "extracted_findings": [{ "domain": "history"|"mse"|"physical_vitals"|"investigations"|"medication"|"substance"|"risk"|"functional"|"other", "label": string, "state": "present"|"absent"|"unknown"|"not_assessed"|"contradictory", "evidence_excerpt": string|null }],`,
    `  "follow_up_questions": string[],`,
    `  "differentials": [{ "category": "likely"|"plausible"|"dangerous", "diagnosis_name": string, "icd_code": string|null, "icd_entity_key": string|null, "urgency": "emergency"|"urgent"|"routine", "supporting_findings": string[], "contradictory_findings": string[], "missing_information": string[], "distinguishing_features": string[], "recommended_investigations": string[], "classification_requirements": string, "cited_source_ids": string[] }],`,
    `  "investigations": [{ "name": string, "category": "laboratory"|"toxicology"|"neuroimaging"|"ecg"|"rating_scale"|"physical_medical"|"specialist_consult", "rationale": string, "urgency": "stat"|"urgent"|"routine" }],`,
    `  "management_considerations": [{ "category": "safety"|"acute_stabilisation"|"biopsychosocial_consideration"|"monitoring"|"disposition"|"follow_up"|"education", "title": string, "consideration_text": string, "precautions": string, "monitoring_items": string[], "cited_source_ids": string[] }],`,
    `  "formulation_summary": { "predisposing": string, "precipitating": string, "perpetuating": string, "protective": string, "uncertainty_notes": string },`,
    `  "cited_source_ids": string[]`,
    `}`,
    `RULES: Keep likely, plausible, and dangerous diagnoses cleanly separated. Never present unsupported percentages. Never cite source IDs outside valid_cited_source_ids. Never treat not_assessed/unknown findings as absent. Non-prescriptive clinician considerations only.`,
    JSON.stringify(base),
  ].join("\n\n");
}

/**
 * mediq-intelligence Central Orchestration Gateway (Blueprint §20, CLAUDE.md rule 7).
 */
export async function runMediqIntelligence(params: {
  supabase: SupabaseClient;
  userId: string;
  clinicalCase: CaseRecordForGateway;
  findings: ClinicalFindingRecord[];
  workflow: AiWorkflow;
  preferredModelId?: string | null;
  docType?: ClinicalDocType;
  draftInput?: DraftDocInput;
}): Promise<GatewayRunSummary> {
  const intake = (params.clinicalCase.structured_intake ?? {}) as Partial<StructuredIntake>;

  // Step 1–2: ADR-008 De-identification gate BEFORE external RAG query or LLM dispatch
  const { sanitized: sanitizedCase, redactionCount, detectedKinds } = deidentifyPayload({
    title: params.clinicalCase.title,
    care_setting: params.clinicalCase.care_setting,
    age_band: params.clinicalCase.age_band,
    sex_at_birth: params.clinicalCase.sex_at_birth,
    chief_complaint: params.clinicalCase.chief_complaint,
    narrative: params.clinicalCase.narrative,
    structured_intake: intake,
  });

  const { sanitized: sanitizedFindings } = deidentifyPayload(params.findings);

  // Step 3–4: Layer 1 Deterministic Safety & Completeness Engine
  const rules = evaluateClinicalRules({
    title: sanitizedCase.title,
    careSetting: sanitizedCase.care_setting,
    ageBand: sanitizedCase.age_band,
    chiefComplaint: sanitizedCase.chief_complaint,
    narrative: sanitizedCase.narrative,
    intake: sanitizedCase.structured_intake,
    findings: sanitizedFindings,
  });

  // Step 5: Layer 2 Curated Knowledge & WHO ICD-11 Retrieval
  const ragQuery = [
    sanitizedCase.chief_complaint,
    ...rules.alerts.map((a) => a.pathwayTitle),
    ...sanitizedFindings.filter((f) => f.state === "present").slice(0, 4).map((f) => f.label),
  ]
    .filter(Boolean)
    .join(" ");

  const rag = await retrieveClinicalContext({
    supabase: params.supabase,
    query: ragQuery || sanitizedCase.title,
    specialtySlug: params.clinicalCase.specialty_slug,
    icdQueries: rules.suggestedIcdQueries.length > 0 ? rules.suggestedIcdQueries : [sanitizedCase.chief_complaint || sanitizedCase.title],
    pathwaySlugs: rules.alerts.map((a) => a.pathwaySlug),
  });

  // Step 6: Query model_registry and active prompt_versions
  const [{ data: modelRows }, { data: promptRow }] = await Promise.all([
    params.supabase.from("model_registry").select("*").eq("is_enabled", true),
    params.supabase
      .from("prompt_versions")
      .select("id, system_prompt")
      .eq("workflow", params.workflow)
      .eq("status", "active")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const models = (modelRows ?? []) as RegistryModelRow[];
  const route = planModelRouting({
    models,
    workflow: params.workflow,
    riskLevel: rules.riskLevel,
    preferredModelId: params.preferredModelId,
    hasConfiguredSecret: hasConfiguredProviderSecret,
  });

  // Ensure a session row exists for telemetry grouping
  const { data: sessionRow } = await params.supabase
    .from("ai_sessions")
    .insert({
      owner_id: params.userId,
      case_id: params.clinicalCase.id,
      workflow: params.workflow,
      title: `${params.workflow} · ${sanitizedCase.title.slice(0, 140)}`,
    })
    .select("id")
    .maybeSingle();

  const recordRunAndEvents = async (opts: {
    status: GatewayRunSummary["status"];
    model: RegistryModelRow | null;
    fallbackUsed: boolean;
    inputTokens: number;
    outputTokens: number;
    latencyMs: number;
    verifiedCitations: SuppliedContextSource[];
    strippedCount: number;
    errorCode?: string;
    stateViolations: string[];
  }) => {
    const costUsd = opts.model
      ? computeEstimatedCostUsd(opts.model, opts.inputTokens, opts.outputTokens)
      : 0;

    const { data: runRow } = await params.supabase
      .from("ai_runs")
      .insert({
        owner_id: params.userId,
        session_id: sessionRow?.id ?? null,
        case_id: params.clinicalCase.id,
        workflow: params.workflow,
        intent: params.workflow,
        risk_level: rules.riskLevel,
        model_registry_id: opts.model?.id ?? null,
        prompt_version_id: promptRow?.id ?? null,
        fallback_used: opts.fallbackUsed,
        redactions_applied: redactionCount,
        retrieved_chunks: rag.chunks.length,
        verified_citations: opts.verifiedCitations.length,
        stripped_citations: opts.strippedCount,
        input_tokens: opts.inputTokens,
        output_tokens: opts.outputTokens,
        estimated_cost_usd: costUsd,
        latency_ms: opts.latencyMs,
        status: opts.status,
        error_code: opts.errorCode ?? null,
      })
      .select("id")
      .single();

    const runId = runRow?.id ?? crypto.randomUUID();

    if (opts.verifiedCitations.length > 0 && runRow?.id) {
      await params.supabase.from("ai_citations").insert(
        opts.verifiedCitations.map((c) => ({
          run_id: runId,
          owner_id: params.userId,
          chunk_id: c.chunkId ?? null,
          reference_id: c.referenceId ?? null,
          source_title: c.sourceTitle.slice(0, 290),
          source_type: c.sourceType,
          source_uri: c.sourceUri ?? null,
          verified: true,
        })),
      );
    }

    if (opts.model && (opts.inputTokens > 0 || opts.outputTokens > 0) && runRow?.id) {
      await params.supabase.from("usage_records").insert({
        owner_id: params.userId,
        run_id: runId,
        workflow: params.workflow,
        provider: opts.model.provider,
        model_registry_id: opts.model.id,
        input_tokens: opts.inputTokens,
        output_tokens: opts.outputTokens,
        estimated_cost_usd: costUsd,
      });
    }

    if (redactionCount > 0) {
      await logSafetyEvent(
        params.supabase,
        params.userId,
        runRow?.id ?? null,
        "pii_redacted",
        "info",
        `Redacted ${redactionCount} identifier pattern(s) (${detectedKinds.join(", ")}) prior to external dispatch.`,
      );
    }
    if (rules.alerts.some((a) => a.severity === "critical")) {
      await logSafetyEvent(
        params.supabase,
        params.userId,
        runRow?.id ?? null,
        "high_risk_red_flag_detected",
        "high",
        `Critical Layer 1 safety rule triggered: ${rules.alerts.filter((a) => a.severity === "critical").map((a) => a.code).join(", ")}.`,
      );
    }
    if (opts.strippedCount > 0) {
      await logSafetyEvent(
        params.supabase,
        params.userId,
        runRow?.id ?? null,
        "unverified_citation_stripped",
        "medium",
        `Stripped ${opts.strippedCount} unverified AI citation reference(s) outside supplied RAG/WHO context.`,
      );
    }
    if (opts.stateViolations.length > 0) {
      await logSafetyEvent(
        params.supabase,
        params.userId,
        runRow?.id ?? null,
        "state_integrity_violation",
        "high",
        opts.stateViolations.join(" | "),
      );
    }
    if (opts.status === "downgrade_blocked") {
      await logSafetyEvent(
        params.supabase,
        params.userId,
        runRow?.id ?? null,
        "downgrade_blocked",
        "medium",
        opts.errorCode ?? "Blocked lower-tier fallback in high-risk clinical workflow.",
      );
    }

    return runId;
  };

  // Handle unconfigured or downgrade-blocked routing cleanly without fabricating AI output
  if (!route.ok) {
    const status = route.reason === "downgrade_blocked" ? "downgrade_blocked" : "provider_unavailable";
    const runId = await recordRunAndEvents({
      status,
      model: route.primaryCandidate,
      fallbackUsed: false,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 0,
      verifiedCitations: [],
      strippedCount: 0,
      errorCode: route.reason,
      stateViolations: [],
    });

    const deterministicDraft =
      params.workflow === "case_document" && params.draftInput
        ? {
            title: `Draft · ${params.docType ?? "admission_assessment"} · ${sanitizedCase.title}`.slice(0, 200),
            content_markdown: buildStructuredDocumentDraft(params.draftInput, params.docType ?? "admission_assessment"),
          }
        : undefined;

    return {
      runId,
      workflow: params.workflow,
      status,
      modelUsed: null,
      riskLevel: rules.riskLevel,
      redactionsApplied: redactionCount,
      detectedIdentifierKinds: detectedKinds,
      rules,
      rag: {
        chunksCount: rag.chunks.length,
        pathwaysCount: rag.pathways.length,
        icdHits: rag.icdHits,
        chunks: rag.chunks,
        pathways: rag.pathways,
      },
      aiDocument: deterministicDraft,
      verifiedCitations: Array.from(rag.suppliedSources.values()).slice(0, 6),
      strippedCitationsCount: 0,
      stateIntegrityViolations: [],
      notice:
        `${route.message} Deterministic Layer 1 red-flag screening, missing-information checks, ` +
        `Layer 2 knowledge retrieval, and WHO ICD-11 suggestions completed.`,
    };
  }

  // Step 7: Dispatch to chosen model (and strictly peer-tier fallback ONLY if permitted)
  const systemPrompt =
    promptRow?.system_prompt ??
    "You are MEDIQ Clinical Intelligence for Psychiatry. Return strict JSON only. Preserve unassessed states explicitly.";
  const userPrompt = buildCaseUserPrompt({
    workflow: params.workflow,
    sanitizedCase,
    findings: sanitizedFindings,
    rules,
    rag,
    docType: params.docType,
  });

  let activeModel = route.primary;
  let fallbackUsed = false;
  let dispatchRes;
  try {
    dispatchRes = await callModelProvider({ model: route.primary, systemPrompt, userPrompt });
  } catch (err) {
    if (route.fallback) {
      activeModel = route.fallback;
      fallbackUsed = true;
      dispatchRes = await callModelProvider({ model: route.fallback, systemPrompt, userPrompt });
    } else if (route.fallbackBlockedReason) {
      const runId = await recordRunAndEvents({
        status: "downgrade_blocked",
        model: route.primary,
        fallbackUsed: false,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
        verifiedCitations: [],
        strippedCount: 0,
        errorCode: "downgrade_blocked",
        stateViolations: [],
      });
      return {
        runId,
        workflow: params.workflow,
        status: "downgrade_blocked",
        modelUsed: null,
        riskLevel: rules.riskLevel,
        redactionsApplied: redactionCount,
        detectedIdentifierKinds: detectedKinds,
        rules,
        rag: {
          chunksCount: rag.chunks.length,
          pathwaysCount: rag.pathways.length,
          icdHits: rag.icdHits,
          chunks: rag.chunks,
          pathways: rag.pathways,
        },
        verifiedCitations: [],
        strippedCitationsCount: 0,
        stateIntegrityViolations: [],
        notice: `${route.fallbackBlockedReason} Configure a peer high-acuity model key or retry later.`,
      };
    } else {
      const message = err instanceof ProviderDispatchError ? err.message : "Model request failed";
      const runId = await recordRunAndEvents({
        status: "provider_unavailable",
        model: route.primary,
        fallbackUsed: false,
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: 0,
        verifiedCitations: [],
        strippedCount: 0,
        errorCode: "provider_error",
        stateViolations: [],
      });
      return {
        runId,
        workflow: params.workflow,
        status: "provider_unavailable",
        modelUsed: null,
        riskLevel: rules.riskLevel,
        redactionsApplied: redactionCount,
        detectedIdentifierKinds: detectedKinds,
        rules,
        rag: {
          chunksCount: rag.chunks.length,
          pathwaysCount: rag.pathways.length,
          icdHits: rag.icdHits,
          chunks: rag.chunks,
          pathways: rag.pathways,
        },
        verifiedCitations: [],
        strippedCitationsCount: 0,
        stateIntegrityViolations: [],
        notice: `${message}. Deterministic Layer 1/2 checks remained active.`,
      };
    }
  }

  // Step 8–9: Parse JSON, validate schema, verify citations, check state integrity
  try {
    const rawJson = extractJsonFromText(dispatchRes.rawText);

    if (params.workflow === "case_document") {
      const parsedDoc = aiDocumentOutputSchema.parse(rawJson);
      const citCheck = verifyCitations(parsedDoc.cited_source_ids, rag.suppliedSources);
      const runId = await recordRunAndEvents({
        status: "succeeded",
        model: activeModel,
        fallbackUsed,
        inputTokens: dispatchRes.inputTokens,
        outputTokens: dispatchRes.outputTokens,
        latencyMs: dispatchRes.latencyMs,
        verifiedCitations: citCheck.verified,
        strippedCount: citCheck.strippedIds.length,
        stateViolations: [],
      });
      return {
        runId,
        workflow: params.workflow,
        status: "succeeded",
        modelUsed: {
          id: activeModel.id,
          displayName: activeModel.display_name,
          provider: activeModel.provider,
          fallbackUsed,
        },
        riskLevel: rules.riskLevel,
        redactionsApplied: redactionCount,
        detectedIdentifierKinds: detectedKinds,
        rules,
        rag: {
          chunksCount: rag.chunks.length,
          pathwaysCount: rag.pathways.length,
          icdHits: rag.icdHits,
          chunks: rag.chunks,
          pathways: rag.pathways,
        },
        aiDocument: {
          title: parsedDoc.title,
          content_markdown: parsedDoc.content_markdown,
        },
        verifiedCitations: citCheck.verified,
        strippedCitationsCount: citCheck.strippedIds.length,
        stateIntegrityViolations: [],
        notice: `Generated editable clinical draft using ${activeModel.display_name}. Remains in draft status until explicitly accepted.`,
      };
    }

    const parsedCase = aiCaseAnalysisOutputSchema.parse(rawJson);
    const safetyPass = enforceOutputSafety(parsedCase, sanitizedFindings);
    const allEmittedRefs = [
      ...parsedCase.cited_source_ids,
      ...parsedCase.differentials.flatMap((d) => d.cited_source_ids),
      ...parsedCase.management_considerations.flatMap((m) => m.cited_source_ids),
    ];
    const citCheck = verifyCitations(allEmittedRefs, rag.suppliedSources);

    const runId = await recordRunAndEvents({
      status: "succeeded",
      model: activeModel,
      fallbackUsed,
      inputTokens: dispatchRes.inputTokens,
      outputTokens: dispatchRes.outputTokens,
      latencyMs: dispatchRes.latencyMs,
      verifiedCitations: citCheck.verified,
      strippedCount: citCheck.strippedIds.length,
      stateViolations: safetyPass.stateIntegrityViolations,
    });

    if (sessionRow?.id) {
      await params.supabase.from("ai_messages").insert({
        session_id: sessionRow.id,
        owner_id: params.userId,
        role: "gateway",
        structured_payload: {
          problem_representation: safetyPass.sanitized.problem_representation,
          differentials_count: safetyPass.sanitized.differentials.length,
          verified_citations: citCheck.verified.length,
        },
      });
    }

    return {
      runId,
      workflow: params.workflow,
      status: "succeeded",
      modelUsed: {
        id: activeModel.id,
        displayName: activeModel.display_name,
        provider: activeModel.provider,
        fallbackUsed,
      },
      riskLevel: rules.riskLevel,
      redactionsApplied: redactionCount,
      detectedIdentifierKinds: detectedKinds,
      rules,
      rag: {
        chunksCount: rag.chunks.length,
        pathwaysCount: rag.pathways.length,
        icdHits: rag.icdHits,
        chunks: rag.chunks,
        pathways: rag.pathways,
      },
      aiAnalysis: safetyPass.sanitized,
      verifiedCitations: citCheck.verified,
      strippedCitationsCount: citCheck.strippedIds.length,
      stateIntegrityViolations: safetyPass.stateIntegrityViolations,
      notice: `Analysis completed via ${activeModel.display_name}${fallbackUsed ? " (peer fallback)" : ""}. Review all hypotheses clinically.`,
    };
  } catch {
    const runId = await recordRunAndEvents({
      status: "validation_failed",
      model: activeModel,
      fallbackUsed,
      inputTokens: dispatchRes.inputTokens,
      outputTokens: dispatchRes.outputTokens,
      latencyMs: dispatchRes.latencyMs,
      verifiedCitations: [],
      strippedCount: 0,
      errorCode: "schema_validation_failed",
      stateViolations: [],
    });
    await logSafetyEvent(
      params.supabase,
      params.userId,
      runId,
      "validation_failed",
      "medium",
      "AI model output failed strict structured JSON validation and was discarded.",
    );

    return {
      runId,
      workflow: params.workflow,
      status: "validation_failed",
      modelUsed: {
        id: activeModel.id,
        displayName: activeModel.display_name,
        provider: activeModel.provider,
        fallbackUsed,
      },
      riskLevel: rules.riskLevel,
      redactionsApplied: redactionCount,
      detectedIdentifierKinds: detectedKinds,
      rules,
      rag: {
        chunksCount: rag.chunks.length,
        pathwaysCount: rag.pathways.length,
        icdHits: rag.icdHits,
        chunks: rag.chunks,
        pathways: rag.pathways,
      },
      verifiedCitations: [],
      strippedCitationsCount: 0,
      stateIntegrityViolations: [],
      notice: "Model output failed strict safety/schema validation and was safely rejected. Deterministic Layer 1/2 checks remain intact.",
    };
  }
}
