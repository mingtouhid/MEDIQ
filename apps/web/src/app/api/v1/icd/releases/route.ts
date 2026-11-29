import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { ICD_RELEASE, ICD_SOURCE, SUPPORTED_ICD_RELEASES } from "@/lib/icd/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  return apiOk({
    defaultRelease: ICD_RELEASE,
    source: ICD_SOURCE,
    releases: SUPPORTED_ICD_RELEASES.map((id) => ({
      releaseId: id,
      title: `WHO ICD-11 MMS · ${id}`,
      language: "en",
    })),
  });
}
