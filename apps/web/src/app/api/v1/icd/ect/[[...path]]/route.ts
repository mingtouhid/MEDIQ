import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { IcdError, proxyWhoJson } from "@/lib/icd/client";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Server-side JSON proxy for @whoicd/icd11ect.
 * Keeps WHO OAuth credentials (ICD_CLIENT_ID / ICD_CLIENT_SECRET) strictly on the server
 * while restricting forwarded requests to read-only /icd/release/11/* and /icd/entity/* paths.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/v1/icd/ect/[[...path]]">) {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  }

  const limited = enforceApiRateLimit(
    request,
    API_RATE_LIMITS.icdProxy,
    viewer?.mode === "signed-in" ? viewer.id : null,
  );
  if (!limited.ok) return limited.response;

  const { path = [] } = await ctx.params;
  try {
    const payload = await proxyWhoJson(path, request.nextUrl.searchParams);
    return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof IcdError) {
      const status = e.code === "not_found" ? 404 : e.code === "bad_request" ? 400 : e.code === "rate_limited" ? 429 : 503;
      return NextResponse.json({ error: e.message }, { status, headers: { "Cache-Control": "private, no-store" } });
    }
    return NextResponse.json({ error: "WHO ICD proxy error." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
