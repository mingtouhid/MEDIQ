import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { IcdError, normalizeRelease, validateIcdCode } from "@/lib/icd/client";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  codeString: z.string().trim().min(2, "Enter an ICD-11 code or cluster.").max(120),
  release: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("validation_error", "Invalid JSON payload.", 400);
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError("validation_error", parsed.error.issues[0].message, 400);
  }

  try {
    const result = await validateIcdCode(parsed.data.codeString, normalizeRelease(parsed.data.release));
    return apiOk(result);
  } catch (e) {
    if (e instanceof IcdError) {
      const status = e.code === "not_found" ? 404 : e.code === "bad_request" ? 400 : e.code === "rate_limited" ? 429 : 503;
      const code = e.code === "not_found" ? "not_found" : e.code === "bad_request" ? "validation_error" : e.code === "rate_limited" ? "rate_limited" : "upstream_unavailable";
      return apiError(code, e.message, status);
    }
    return apiError("upstream_unavailable", "WHO ICD-11 code validation failed.", 503);
  }
}
