import "server-only";
import type { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer, hasPermission } from "@/lib/auth";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { runCaseIntelligenceWorkflow } from "./orchestrate";
import { DOC_TYPES, type ClinicalDocType } from "./shared";
import type { AiWorkflow } from "@/lib/ai/schemas";

const uuidSchema = z.string().uuid("Invalid case identifier.");

const workflowBodySchema = z.object({
  preferredModelId: z.string().trim().max(120).optional().nullable(),
  docType: z.enum(DOC_TYPES.map((d) => d.value) as [ClinicalDocType, ...ClinicalDocType[]]).optional(),
});

export async function requireClinicalApiContext(): Promise<
  | { ok: true; supabase: SupabaseClient; userId: string }
  | { ok: false; response: ReturnType<typeof apiError> }
> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return { ok: false, response: apiError("unauthenticated", "Sign in required.", 401) };
  }
  if (!viewer.onboarded) {
    return { ok: false, response: apiError("forbidden", "Complete onboarding before accessing clinical tools.", 403) };
  }
  const permitted = await hasPermission("clinical.use");
  if (!permitted) {
    return { ok: false, response: apiError("forbidden", "Clinical role permission is required.", 403) };
  }
  return { ok: true, supabase, userId: viewer.id };
}

export async function handleCaseWorkflowPost(
  request: NextRequest,
  caseIdRaw: string,
  workflow: Exclude<AiWorkflow, "clinical_explain">,
) {
  const ctx = await requireClinicalApiContext();
  if (!ctx.ok) return ctx.response;

  const limited = enforceApiRateLimit(request, API_RATE_LIMITS.aiWorkflow, ctx.userId);
  if (!limited.ok) return limited.response;

  const parsedId = uuidSchema.safeParse(caseIdRaw);
  if (!parsedId.success) {
    return apiError("validation_error", parsedId.error.issues[0].message, 400);
  }

  let bodyRaw: unknown = {};
  try {
    const text = await request.text();
    bodyRaw = text ? JSON.parse(text) : {};
  } catch {
    return apiError("validation_error", "Malformed JSON request body.", 400);
  }

  const parsedBody = workflowBodySchema.safeParse(bodyRaw);
  if (!parsedBody.success) {
    return apiError("validation_error", parsedBody.error.issues[0].message, 400);
  }

  try {
    const summary = await runCaseIntelligenceWorkflow({
      supabase: ctx.supabase,
      userId: ctx.userId,
      caseId: parsedId.data,
      workflow,
      preferredModelId: parsedBody.data.preferredModelId,
      docType: parsedBody.data.docType,
    });
    return apiOk(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not run clinical intelligence workflow.";
    if (message.toLowerCase().includes("not found")) {
      return apiError("not_found", "Clinical case not found.", 404);
    }
    return apiError("internal_error", message, 500);
  }
}
