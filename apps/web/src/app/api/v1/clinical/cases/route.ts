import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { requireClinicalApiContext } from "@/lib/clinical/api-helpers";
import { createClinicalCaseRecord } from "@/lib/clinical/orchestrate";
import { caseCreateSchema } from "@/lib/clinical/shared";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await requireClinicalApiContext();
  if (!ctx.ok) return ctx.response;

  const { data, error } = await ctx.supabase
    .from("clinical_cases")
    .select("id, specialty_slug, title, care_setting, age_band, sex_at_birth, chief_complaint, status, redaction_count, last_analysed_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error) return apiError("internal_error", "Could not load clinical cases.", 500);
  return apiOk({ cases: data ?? [] });
}

export async function POST(request: NextRequest) {
  const ctx = await requireClinicalApiContext();
  if (!ctx.ok) return ctx.response;

  const limited = enforceApiRateLimit(request, API_RATE_LIMITS.clinicalCaseWrite, ctx.userId);
  if (!limited.ok) return limited.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return apiError("validation_error", "Invalid JSON payload.", 400);
  }

  const parsed = caseCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError("validation_error", parsed.error.issues[0].message, 400, parsed.error.issues);
  }

  try {
    const created = await createClinicalCaseRecord(ctx.supabase, ctx.userId, parsed.data);
    return apiOk(created, { status: 201 });
  } catch (err) {
    return apiError("internal_error", err instanceof Error ? err.message : "Failed to create case.", 500);
  }
}
