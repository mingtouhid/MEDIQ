import { NextResponse } from "next/server";
import { ICD_RELEASE, ICD_SOURCE } from "@/lib/icd/client";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/health: public, non-sensitive service status for monitoring.
 * Never returns keys, user data or environment values; only which sources are in use.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
      database: isSupabaseConfigured ? "configured" : "preview",
      icd: { source: ICD_SOURCE, release: ICD_RELEASE },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
