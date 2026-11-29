import type { NextRequest } from "next/server";
import { z } from "zod";
import { deidentifyText } from "@/lib/ai/deidentify";
import { apiError, apiOk } from "@/lib/api/response";
import { requireClinicalApiContext } from "@/lib/clinical/api-helpers";
import { evaluateClinicalRules, type ClinicalFindingRecord } from "@/lib/clinical/rules";
import type { StructuredIntake } from "@/lib/clinical/shared";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid("Invalid case identifier.");

const patchSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  chief_complaint: z.string().trim().max(500).optional(),
  narrative: z.string().trim().max(30000).optional(),
  status: z.enum(["intake", "analysed", "archived"]).optional(),
});

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireClinicalApiContext();
  if (!ctx.ok) return ctx.response;

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return apiError("validation_error", parsedId.error.issues[0].message, 400);

  const [caseRes, findingsRes, diffRes, invRes, planRes, docRes] = await Promise.all([
    ctx.supabase.from("clinical_cases").select("*").eq("id", parsedId.data).maybeSingle(),
    ctx.supabase.from("case_findings").select("*").eq("case_id", parsedId.data).order("created_at", { ascending: true }),
    ctx.supabase.from("case_differentials").select("*").eq("case_id", parsedId.data).order("sort_order", { ascending: true }),
    ctx.supabase.from("case_investigations").select("*").eq("case_id", parsedId.data).order("created_at", { ascending: true }),
    ctx.supabase.from("case_management_plans").select("*").eq("case_id", parsedId.data).order("created_at", { ascending: true }),
    ctx.supabase.from("clinical_documents").select("*").eq("case_id", parsedId.data).order("created_at", { ascending: false }),
  ]);

  if (!caseRes.data) return apiError("not_found", "Clinical case not found.", 404);

  const rules = evaluateClinicalRules({
    title: caseRes.data.title,
    careSetting: caseRes.data.care_setting,
    ageBand: caseRes.data.age_band,
    chiefComplaint: caseRes.data.chief_complaint,
    narrative: caseRes.data.narrative,
    intake: (caseRes.data.structured_intake ?? {}) as Partial<StructuredIntake>,
    findings: (findingsRes.data ?? []) as ClinicalFindingRecord[],
  });

  return apiOk({
    case: caseRes.data,
    findings: findingsRes.data ?? [],
    differentials: diffRes.data ?? [],
    investigations: invRes.data ?? [],
    management_plans: planRes.data ?? [],
    documents: docRes.data ?? [],
    rules,
  });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireClinicalApiContext();
  if (!ctx.ok) return ctx.response;

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return apiError("validation_error", parsedId.error.issues[0].message, 400);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return apiError("validation_error", "Invalid JSON payload.", 400);
  }
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) return apiError("validation_error", parsed.error.issues[0].message, 400);

  const updates: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) updates.title = deidentifyText(parsed.data.title).sanitizedText;
  if (parsed.data.chief_complaint !== undefined) updates.chief_complaint = deidentifyText(parsed.data.chief_complaint).sanitizedText;
  if (parsed.data.narrative !== undefined) updates.narrative = deidentifyText(parsed.data.narrative).sanitizedText;
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;

  const { data, error } = await ctx.supabase
    .from("clinical_cases")
    .update(updates)
    .eq("id", parsedId.data)
    .select("id, title, status, updated_at")
    .maybeSingle();

  if (error) return apiError("internal_error", "Could not update clinical case.", 500);
  if (!data) return apiError("not_found", "Clinical case not found.", 404);
  return apiOk({ case: data });
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ctx = await requireClinicalApiContext();
  if (!ctx.ok) return ctx.response;

  const { id } = await context.params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return apiError("validation_error", parsedId.error.issues[0].message, 400);

  const { error } = await ctx.supabase.from("clinical_cases").delete().eq("id", parsedId.data);
  if (error) return apiError("internal_error", "Could not delete clinical case.", 500);
  return apiOk({ deleted: parsedId.data });
}
