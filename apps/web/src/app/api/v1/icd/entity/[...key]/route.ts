import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { getIcdEntity, IcdError, isValidKey, normalizeRelease } from "@/lib/icd/client";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/icd/entity/[...key]">) {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const { key } = await ctx.params;
  const joined = key.join("/");
  if (!isValidKey(joined)) {
    return apiError("validation_error", "Invalid ICD-11 entity key.", 400);
  }
  const release = normalizeRelease(request.nextUrl.searchParams.get("release"));

  try {
    const entity = await getIcdEntity(joined, release);
    return apiOk(entity);
  } catch (e) {
    if (e instanceof IcdError) {
      const status = e.code === "not_found" ? 404 : e.code === "bad_request" ? 400 : e.code === "rate_limited" ? 429 : 503;
      const code = e.code === "not_found" ? "not_found" : e.code === "bad_request" ? "validation_error" : e.code === "rate_limited" ? "rate_limited" : "upstream_unavailable";
      return apiError(code, e.message, status);
    }
    return apiError("upstream_unavailable", "Could not retrieve ICD-11 entity.", 503);
  }
}
