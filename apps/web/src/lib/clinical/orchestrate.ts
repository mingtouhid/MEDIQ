import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deidentifyPayload } from "@/lib/ai/deidentify";
import { runMediqIntelligence, type CaseRecordForGateway, type GatewayRunSummary } from "@/lib/ai/gateway";
import type { AiWorkflow } from "@/lib/ai/schemas";
import { evaluateClinicalRules, type ClinicalFindingRecord } from "./rules";
import {
  buildInitialFindingsFromIntake,
  caseCreateSchema,
  type ClinicalDocType,
  type DraftDocInput,
  type StructuredIntake,
} from "./shared";
import { z } from "zod";

export async function createClinicalCaseRecord(
  supabase: SupabaseClient,
  userId: string,
  rawInput: z.infer<typeof caseCreateSchema>,
): Promise<{ caseId: string; redactionCount: number; detectedKinds: string[] }> {
  const input = caseCreateSchema.parse(rawInput);

  // De-identify narrative and free-text fields before writing to DB
  const { sanitized, redactionCount, detectedKinds } = deidentifyPayload({
    title: input.title,
    chief_complaint: input.chief_complaint,
    narrative: input.narrative,
    structured_intake: input.structured_intake,
  });

  const initialFindings = buildInitialFindingsFromIntake(sanitized.chief_complaint, sanitized.structured_intake);
  const rules = evaluateClinicalRules({
    title: sanitized.title,
    careSetting: input.care_setting,
    ageBand: input.age_band,
    chiefComplaint: sanitized.chief_complaint,
    narrative: sanitized.narrative,
    intake: sanitized.structured_intake,
    findings: initialFindings,
  });

  const { data: created, error } = await supabase
    .from("clinical_cases")
    .insert({
      owner_id: userId,
      specialty_slug: "psychiatry",
      title: sanitized.title,
      care_setting: input.care_setting,
      age_band: input.age_band,
      sex_at_birth: input.sex_at_birth,
      chief_complaint: sanitized.chief_complaint,
      narrative: sanitized.narrative,
      structured_intake: sanitized.structured_intake,
      anonymisation_confirmed: input.anonymisation_confirmed,
      redaction_count: redactionCount,
      problem_representation: rules.deterministicProblemRepresentation,
      follow_up_questions: rules.followUpQuestions,
      status: "intake",
    })
    .select("id")
    .single();

  if (error || !created) {
    throw new Error(error?.message || "Could not create clinical case.");
  }

  if (initialFindings.length > 0) {
    await supabase.from("case_findings").insert(
      initialFindings.map((f) => ({
        case_id: created.id,
        owner_id: userId,
        domain: f.domain,
        label: f.label,
        state: f.state,
        provenance: f.provenance,
        evidence_excerpt: f.evidence_excerpt,
        clinician_confirmed: f.clinician_confirmed,
      })),
    );
  }

  return { caseId: created.id, redactionCount, detectedKinds };
}

export async function runCaseIntelligenceWorkflow(params: {
  supabase: SupabaseClient;
  userId: string;
  caseId: string;
  workflow: Exclude<AiWorkflow, "clinical_explain">;
  preferredModelId?: string | null;
  docType?: ClinicalDocType;
}): Promise<GatewayRunSummary> {
  const [
    { data: caseRow },
    { data: findingRows },
    { data: diffRows },
    { data: invRows },
    { data: planRows },
  ] = await Promise.all([
    params.supabase.from("clinical_cases").select("*").eq("id", params.caseId).maybeSingle(),
    params.supabase.from("case_findings").select("*").eq("case_id", params.caseId).order("created_at", { ascending: true }),
    params.supabase.from("case_differentials").select("*").eq("case_id", params.caseId).order("sort_order", { ascending: true }),
    params.supabase.from("case_investigations").select("*").eq("case_id", params.caseId).order("created_at", { ascending: true }),
    params.supabase.from("case_management_plans").select("*").eq("case_id", params.caseId).order("created_at", { ascending: true }),
  ]);

  if (!caseRow) {
    throw new Error("Clinical case not found.");
  }

  const clinicalCase = caseRow as CaseRecordForGateway;
  const findings = (findingRows ?? []) as (ClinicalFindingRecord & { id: string; provenance: string })[];

  const draftInput: DraftDocInput = {
    title: clinicalCase.title,
    ageBand: clinicalCase.age_band,
    sexAtBirth: clinicalCase.sex_at_birth,
    careSetting: clinicalCase.care_setting,
    chiefComplaint: clinicalCase.chief_complaint,
    narrative: clinicalCase.narrative,
    structuredIntake: (clinicalCase.structured_intake ?? {}) as Partial<StructuredIntake>,
    problemRepresentation: clinicalCase.problem_representation,
    findings,
    differentials: (diffRows ?? []) as DraftDocInput["differentials"],
    investigations: (invRows ?? []) as DraftDocInput["investigations"],
    plans: (planRows ?? []) as DraftDocInput["plans"],
  };

  const result = await runMediqIntelligence({
    supabase: params.supabase,
    userId: params.userId,
    clinicalCase,
    findings,
    workflow: params.workflow,
    preferredModelId: params.preferredModelId,
    docType: params.docType,
    draftInput,
  });

  // Persist WHO ICD-11 suggestions + deterministic fallback updates cleanly
  const icdSuggestions = result.rag.icdHits
    .filter((h) => h.key)
    .slice(0, 8)
    .map((h) => ({ key: h.key, code: h.code, title: h.title }));

  if (params.workflow === "case_document" && result.aiDocument) {
    await params.supabase.from("clinical_documents").insert({
      case_id: params.caseId,
      owner_id: params.userId,
      doc_type: params.docType ?? "admission_assessment",
      title: result.aiDocument.title.slice(0, 200),
      content_markdown: result.aiDocument.content_markdown,
      status: "draft",
      provenance: result.status === "succeeded" ? "ai_interpretation" : "clinician_entered",
    });
    return result;
  }

  if (result.aiAnalysis) {
    const analysis = result.aiAnalysis;

    await params.supabase
      .from("clinical_cases")
      .update({
        problem_representation: analysis.problem_representation,
        formulation_summary: analysis.formulation_summary,
        follow_up_questions:
          analysis.follow_up_questions.length > 0 ? analysis.follow_up_questions : result.rules.followUpQuestions,
        icd_suggestions: icdSuggestions,
        status: "analysed",
        last_analysed_at: new Date().toISOString(),
      })
      .eq("id", params.caseId);

    // Append new extracted findings only if not colliding with existing clinician-confirmed labels
    const existingLabels = new Set(findings.map((f) => f.label.trim().toLowerCase()));
    const toInsertFindings = analysis.extracted_findings.filter(
      (f) => !existingLabels.has(f.label.trim().toLowerCase()),
    );
    if (toInsertFindings.length > 0) {
      await params.supabase.from("case_findings").insert(
        toInsertFindings.map((f) => ({
          case_id: params.caseId,
          owner_id: params.userId,
          domain: f.domain,
          label: f.label,
          state: f.state,
          provenance: "ai_interpretation",
          evidence_excerpt: f.evidence_excerpt ?? null,
          clinician_confirmed: false,
        })),
      );
    }

    if (params.workflow === "case_analyse" || params.workflow === "case_differential") {
      // Refresh ONLY unreviewed AI differentials so clinician-reviewed items are preserved
      await params.supabase
        .from("case_differentials")
        .delete()
        .eq("case_id", params.caseId)
        .eq("provenance", "ai_interpretation")
        .eq("clinician_status", "unreviewed");

      if (analysis.differentials.length > 0) {
        await params.supabase.from("case_differentials").insert(
          analysis.differentials.map((d, idx) => ({
            case_id: params.caseId,
            owner_id: params.userId,
            category: d.category,
            diagnosis_name: d.diagnosis_name,
            icd_code: d.icd_code ?? null,
            icd_entity_key: d.icd_entity_key ?? null,
            urgency: d.urgency,
            supporting_findings: d.supporting_findings,
            contradictory_findings: d.contradictory_findings,
            missing_information: d.missing_information,
            distinguishing_features: d.distinguishing_features,
            recommended_investigations: d.recommended_investigations,
            classification_requirements: d.classification_requirements,
            references_meta: result.verifiedCitations.slice(0, 4),
            provenance: "ai_interpretation",
            clinician_status: "unreviewed",
            sort_order: idx,
          })),
        );
      }
    }

    if (params.workflow === "case_analyse") {
      // Refresh only suggested unreviewed AI investigations & plans
      await params.supabase
        .from("case_investigations")
        .delete()
        .eq("case_id", params.caseId)
        .eq("provenance", "ai_interpretation")
        .eq("status", "suggested");

      if (analysis.investigations.length > 0) {
        await params.supabase.from("case_investigations").insert(
          analysis.investigations.map((inv) => ({
            case_id: params.caseId,
            owner_id: params.userId,
            name: inv.name,
            category: inv.category,
            rationale: inv.rationale,
            urgency: inv.urgency,
            status: "suggested",
            provenance: "ai_interpretation",
          })),
        );
      }

      await params.supabase
        .from("case_management_plans")
        .delete()
        .eq("case_id", params.caseId)
        .eq("provenance", "ai_interpretation")
        .eq("clinician_decision", "pending");

      if (analysis.management_considerations.length > 0) {
        await params.supabase.from("case_management_plans").insert(
          analysis.management_considerations.map((plan) => ({
            case_id: params.caseId,
            owner_id: params.userId,
            category: plan.category,
            title: plan.title,
            consideration_text: plan.consideration_text,
            precautions: plan.precautions,
            monitoring_items: plan.monitoring_items,
            references_meta: result.verifiedCitations.slice(0, 3),
            provenance: "ai_interpretation",
            clinician_decision: "pending",
          })),
        );
      }
    }
  } else {
    // Deterministic/RAG-only fallback update (no AI claims injected)
    await params.supabase
      .from("clinical_cases")
      .update({
        problem_representation: clinicalCase.problem_representation || result.rules.deterministicProblemRepresentation,
        follow_up_questions: result.rules.followUpQuestions,
        icd_suggestions: icdSuggestions,
        last_analysed_at: new Date().toISOString(),
      })
      .eq("id", params.caseId);
  }

  return result;
}
