import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { ICD_SOURCE, IcdError, normalizeRelease, searchIcd } from "@/lib/icd/client";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

const querySchema = z.string().trim().min(2, "Enter at least 2 characters.").max(100);

export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const limited = enforceApiRateLimit(
    request,
    API_RATE_LIMITS.icdProxy,
    viewer?.mode === "signed-in" ? viewer.id : null,
  );
  if (!limited.ok) return limited.response;

  const parsed = querySchema.safeParse(request.nextUrl.searchParams.get("q") ?? "");
  if (!parsed.success) {
    return apiError("validation_error", parsed.error.issues[0].message, 400);
  }
  const release = normalizeRelease(request.nextUrl.searchParams.get("release"));

  try {
    const hits = await searchIcd(parsed.data, 25, release);
    return apiOk({ query: parsed.data, release, source: ICD_SOURCE, hits });
  } catch (e) {
    if (e instanceof IcdError) {
      const status = e.code === "bad_request" ? 400 : e.code === "rate_limited" ? 429 : 503;
      return apiError(e.code === "bad_request" ? "validation_error" : e.code === "rate_limited" ? "rate_limited" : "upstream_unavailable", e.message, status);
    }
    return apiError("upstream_unavailable", "WHO ICD-11 search failed.", 503);
  }
}
