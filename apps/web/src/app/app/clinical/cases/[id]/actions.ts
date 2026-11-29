"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { deidentifyText } from "@/lib/ai/deidentify";
import type { GatewayRunSummary } from "@/lib/ai/gateway";
import type { AiWorkflow } from "@/lib/ai/schemas";
import { getViewer, hasPermission } from "@/lib/auth";
import { runCaseIntelligenceWorkflow } from "@/lib/clinical/orchestrate";
import { DOC_TYPES, FINDING_DOMAINS, type ClinicalDocType } from "@/lib/clinical/shared";
import { createClient } from "@/lib/supabase/server";

export type CaseActionResult = { error?: string; ok?: string; gateway?: GatewayRunSummary };

const uuidSchema = z.string().uuid();

async function ensureClinicalSession() {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return null;
  if (!(await hasPermission("clinical.use"))) return null;
  return { viewer, supabase };
}

export async function runCaseGatewayAction(
  _prev: CaseActionResult,
  formData: FormData,
): Promise<CaseActionResult> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return { error: "Sign in with a clinical role to run case intelligence." };

  const caseId = uuidSchema.safeParse(formData.get("caseId"));
  const workflow = z
    .enum(["case_analyse", "case_differential", "case_formulation", "case_document"])
    .safeParse(formData.get("workflow"));
  const docTypeRaw = String(formData.get("docType") ?? "admission_assessment");
  const preferredModelRaw = String(formData.get("preferredModelId") ?? "").trim() || null;

  if (!caseId.success || !workflow.success) {
    return { error: "Invalid workflow request." };
  }

  const validDocTypes = DOC_TYPES.map((d) => d.value) as [ClinicalDocType, ...ClinicalDocType[]];
  const docType = validDocTypes.includes(docTypeRaw as ClinicalDocType)
    ? (docTypeRaw as ClinicalDocType)
    : "admission_assessment";

  try {
    const gateway = await runCaseIntelligenceWorkflow({
      supabase: ctx.supabase,
      userId: ctx.viewer.id,
      caseId: caseId.data,
      workflow: workflow.data as Exclude<AiWorkflow, "clinical_explain">,
      preferredModelId: preferredModelRaw,
      docType,
    });
    revalidatePath(`/app/clinical/cases/${caseId.data}`);
    return { ok: gateway.notice, gateway };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not run gateway workflow." };
  }
}

export async function addFindingAction(_prev: CaseActionResult, formData: FormData): Promise<CaseActionResult> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return { error: "Sign in required." };

  const schema = z.object({
    caseId: z.string().uuid(),
    domain: z.enum(FINDING_DOMAINS.map((d) => d.value) as [string, ...string[]]),
    label: z.string().trim().min(1, "Finding label required.").max(200),
    state: z.enum(["present", "absent", "unknown", "not_assessed", "contradictory"]),
    evidence_excerpt: z.string().trim().max(1000).optional(),
  });

  const parsed = schema.safeParse({
    caseId: formData.get("caseId"),
    domain: formData.get("domain"),
    label: formData.get("label"),
    state: formData.get("state"),
    evidence_excerpt: formData.get("evidence_excerpt") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const cleanLabel = deidentifyText(parsed.data.label).sanitizedText;
  const cleanExcerpt = parsed.data.evidence_excerpt ? deidentifyText(parsed.data.evidence_excerpt).sanitizedText : null;

  const { error } = await ctx.supabase.from("case_findings").insert({
    case_id: parsed.data.caseId,
    owner_id: ctx.viewer.id,
    domain: parsed.data.domain,
    label: cleanLabel,
    state: parsed.data.state,
    provenance: "clinician_entered",
    evidence_excerpt: cleanExcerpt,
    clinician_confirmed: true,
  });
  if (error) return { error: error.message };

  revalidatePath(`/app/clinical/cases/${parsed.data.caseId}`);
  return { ok: "Finding saved." };
}

export async function updateFindingStateFormAction(formData: FormData): Promise<void> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return;

  const caseId = uuidSchema.safeParse(formData.get("caseId"));
  const findingId = uuidSchema.safeParse(formData.get("findingId"));
  const state = z
    .enum(["present", "absent", "unknown", "not_assessed", "contradictory"])
    .safeParse(formData.get("state"));

  if (!caseId.success || !findingId.success || !state.success) return;

  await ctx.supabase
    .from("case_findings")
    .update({
      state: state.data,
      provenance: "clinician_confirmed",
      clinician_confirmed: true,
    })
    .eq("id", findingId.data)
    .eq("case_id", caseId.data);

  revalidatePath(`/app/clinical/cases/${caseId.data}`);
}

export async function deleteFindingFormAction(formData: FormData): Promise<void> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return;
  const caseId = uuidSchema.safeParse(formData.get("caseId"));
  const findingId = uuidSchema.safeParse(formData.get("findingId"));
  if (!caseId.success || !findingId.success) return;

  await ctx.supabase.from("case_findings").delete().eq("id", findingId.data).eq("case_id", caseId.data);
  revalidatePath(`/app/clinical/cases/${caseId.data}`);
}

export async function addDifferentialAction(_prev: CaseActionResult, formData: FormData): Promise<CaseActionResult> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return { error: "Sign in required." };

  const schema = z.object({
    caseId: z.string().uuid(),
    category: z.enum(["likely", "plausible", "dangerous"]),
    diagnosis_name: z.string().trim().min(2).max(240),
    icd_code: z.string().trim().max(40).optional(),
    urgency: z.enum(["emergency", "urgent", "routine"]).default("routine"),
    notes: z.string().trim().max(2000).optional(),
  });

  const parsed = schema.safeParse({
    caseId: formData.get("caseId"),
    category: formData.get("category"),
    diagnosis_name: formData.get("diagnosis_name"),
    icd_code: formData.get("icd_code") || undefined,
    urgency: formData.get("urgency") || "routine",
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await ctx.supabase.from("case_differentials").insert({
    case_id: parsed.data.caseId,
    owner_id: ctx.viewer.id,
    category: parsed.data.category,
    diagnosis_name: deidentifyText(parsed.data.diagnosis_name).sanitizedText,
    icd_code: parsed.data.icd_code ?? null,
    urgency: parsed.data.urgency,
    classification_requirements: parsed.data.notes ? deidentifyText(parsed.data.notes).sanitizedText : null,
    provenance: "clinician_entered",
    clinician_status: "considering",
  });
  if (error) return { error: error.message };

  revalidatePath(`/app/clinical/cases/${parsed.data.caseId}`);
  return { ok: "Differential hypothesis added." };
}

export async function updateDifferentialStatusFormAction(formData: FormData): Promise<void> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return;
  const caseId = uuidSchema.safeParse(formData.get("caseId"));
  const diffId = uuidSchema.safeParse(formData.get("diffId"));
  const status = z
    .enum(["unreviewed", "considering", "prioritised", "deprioritised", "ruled_out"])
    .safeParse(formData.get("clinician_status"));
  if (!caseId.success || !diffId.success || !status.success) return;

  await ctx.supabase
    .from("case_differentials")
    .update({ clinician_status: status.data, provenance: "clinician_confirmed" })
    .eq("id", diffId.data)
    .eq("case_id", caseId.data);

  revalidatePath(`/app/clinical/cases/${caseId.data}`);
}

export async function updateInvestigationStatusFormAction(formData: FormData): Promise<void> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return;
  const caseId = uuidSchema.safeParse(formData.get("caseId"));
  const invId = uuidSchema.safeParse(formData.get("invId"));
  const status = z
    .enum(["suggested", "planned_outside_mediq", "completed", "deferred", "not_indicated"])
    .safeParse(formData.get("status"));
  if (!caseId.success || !invId.success || !status.success) return;

  await ctx.supabase
    .from("case_investigations")
    .update({ status: status.data, provenance: "clinician_confirmed" })
    .eq("id", invId.data)
    .eq("case_id", caseId.data);

  revalidatePath(`/app/clinical/cases/${caseId.data}`);
}

export async function addInvestigationAction(_prev: CaseActionResult, formData: FormData): Promise<CaseActionResult> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return { error: "Sign in required." };
  const schema = z.object({
    caseId: z.string().uuid(),
    name: z.string().trim().min(2).max(200),
    category: z.enum(["laboratory", "toxicology", "neuroimaging", "ecg", "rating_scale", "physical_medical", "specialist_consult"]),
    urgency: z.enum(["stat", "urgent", "routine"]),
    rationale: z.string().trim().max(1500).default(""),
  });
  const parsed = schema.safeParse({
    caseId: formData.get("caseId"),
    name: formData.get("name"),
    category: formData.get("category"),
    urgency: formData.get("urgency"),
    rationale: formData.get("rationale") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await ctx.supabase.from("case_investigations").insert({
    case_id: parsed.data.caseId,
    owner_id: ctx.viewer.id,
    name: deidentifyText(parsed.data.name).sanitizedText,
    category: parsed.data.category,
    urgency: parsed.data.urgency,
    rationale: deidentifyText(parsed.data.rationale).sanitizedText,
    status: "planned_outside_mediq",
    provenance: "clinician_entered",
  });
  if (error) return { error: error.message };
  revalidatePath(`/app/clinical/cases/${parsed.data.caseId}`);
  return { ok: "Investigation logged." };
}

export async function updatePlanDecisionFormAction(formData: FormData): Promise<void> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return;
  const caseId = uuidSchema.safeParse(formData.get("caseId"));
  const planId = uuidSchema.safeParse(formData.get("planId"));
  const decision = z
    .enum(["pending", "accepted_for_plan", "deferred", "not_applicable"])
    .safeParse(formData.get("clinician_decision"));
  if (!caseId.success || !planId.success || !decision.success) return;

  await ctx.supabase
    .from("case_management_plans")
    .update({ clinician_decision: decision.data, provenance: "clinician_confirmed" })
    .eq("id", planId.data)
    .eq("case_id", caseId.data);

  revalidatePath(`/app/clinical/cases/${caseId.data}`);
}

export async function saveDocumentAction(_prev: CaseActionResult, formData: FormData): Promise<CaseActionResult> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return { error: "Sign in required." };
  const schema = z.object({
    caseId: z.string().uuid(),
    docId: z.string().uuid(),
    title: z.string().trim().min(2).max(200),
    content_markdown: z.string().trim().min(5).max(40000),
    accept: z.boolean(),
  });
  const parsed = schema.safeParse({
    caseId: formData.get("caseId"),
    docId: formData.get("docId"),
    title: formData.get("title"),
    content_markdown: formData.get("content_markdown"),
    accept: formData.get("intent") === "accept",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const updates: Record<string, unknown> = {
    title: deidentifyText(parsed.data.title).sanitizedText,
    content_markdown: deidentifyText(parsed.data.content_markdown).sanitizedText,
    provenance: "clinician_confirmed",
  };
  if (parsed.data.accept) {
    updates.status = "clinician_accepted";
    updates.accepted_at = new Date().toISOString();
    updates.accepted_by = ctx.viewer.id;
  }

  const { error } = await ctx.supabase
    .from("clinical_documents")
    .update(updates)
    .eq("id", parsed.data.docId)
    .eq("case_id", parsed.data.caseId);

  if (error) return { error: error.message };
  revalidatePath(`/app/clinical/cases/${parsed.data.caseId}`);
  return { ok: parsed.data.accept ? "Document marked as clinician-reviewed and accepted." : "Draft saved." };
}

export async function createLinkedCodingSessionAction(_prev: CaseActionResult, formData: FormData): Promise<CaseActionResult> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return { error: "Sign in required." };

  const schema = z.object({
    caseId: z.string().uuid(),
    title: z.string().trim().min(2).max(200),
    release_id: z.string().regex(/^\d{4}-\d{2}$/).default("2026-01"),
  });
  const parsed = schema.safeParse({
    caseId: formData.get("caseId"),
    title: formData.get("title"),
    release_id: formData.get("release_id") || "2026-01",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await ctx.supabase.from("icd_coding_sessions").insert({
    owner_id: ctx.viewer.id,
    case_id: parsed.data.caseId,
    release_id: parsed.data.release_id,
    title: deidentifyText(parsed.data.title).sanitizedText,
    notes: "Linked from Clinical Case Solver",
  });
  if (error) return { error: error.message };

  revalidatePath(`/app/clinical/cases/${parsed.data.caseId}`);
  return { ok: "Linked ICD-11 coding session created." };
}

export async function submitAiFeedbackAction(_prev: CaseActionResult, formData: FormData): Promise<CaseActionResult> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return { error: "Sign in required." };

  const schema = z.object({
    caseId: z.string().uuid(),
    runId: z.string().uuid(),
    rating: z.enum(["helpful", "needs_correction", "unsafe_or_inaccurate"]),
    comment: z.string().trim().max(1500).optional(),
  });
  const parsed = schema.safeParse({
    caseId: formData.get("caseId"),
    runId: formData.get("runId"),
    rating: formData.get("rating"),
    comment: formData.get("comment") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const cleanComment = parsed.data.comment ? deidentifyText(parsed.data.comment).sanitizedText : null;
  const { error } = await ctx.supabase.from("ai_feedback").insert({
    run_id: parsed.data.runId,
    owner_id: ctx.viewer.id,
    rating: parsed.data.rating,
    comment: cleanComment,
  });
  if (error) return { error: error.message };

  if (parsed.data.rating === "unsafe_or_inaccurate") {
    await ctx.supabase.from("safety_events").insert({
      owner_id: ctx.viewer.id,
      run_id: parsed.data.runId,
      event_type: "clinician_safety_report",
      severity: "high",
      redacted_detail: cleanComment ? `Clinician safety flag: ${cleanComment.slice(0, 400)}` : "Clinician flagged AI output for governance review",
    });
  }

  revalidatePath(`/app/clinical/cases/${parsed.data.caseId}`);
  return { ok: "Feedback recorded for quality & safety review." };
}

export async function deleteCaseAction(formData: FormData): Promise<void> {
  const ctx = await ensureClinicalSession();
  if (!ctx) return;
  const caseId = uuidSchema.safeParse(formData.get("caseId"));
  if (!caseId.success) return;

  await ctx.supabase.from("clinical_cases").delete().eq("id", caseId.data);
  revalidatePath("/app/clinical");
  redirect("/app/clinical");
}
