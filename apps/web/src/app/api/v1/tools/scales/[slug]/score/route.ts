import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import {
  INTERACTIVE_SCALES,
  interpretRestrictedExternalScore,
  scoreInteractiveScale,
  type InteractiveScaleDef,
} from "@/lib/tools/scales";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  responses: z.record(z.string(), z.number()).optional(),
  externalScore: z.number().optional(),
  saveSession: z.boolean().optional().default(false),
  caseId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2).max(200).optional(),
  notes: z.string().trim().max(2000).optional().default(""),
});

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const { slug } = await context.params;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return apiError("validation_error", "Invalid JSON body.", 400);
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return apiError("validation_error", parsed.error.issues[0].message, 400);

  let result;
  try {
    if (slug in INTERACTIVE_SCALES) {
      result = scoreInteractiveScale(slug as InteractiveScaleDef["slug"], parsed.data.responses ?? {});
    } else if (slug === "panss" || slug === "moca" || slug === "mmse") {
      if (typeof parsed.data.externalScore !== "number") {
        return apiError("validation_error", "Provide externalScore for licensed external instruments.", 400);
      }
      result = interpretRestrictedExternalScore(slug, parsed.data.externalScore);
    } else {
      return apiError("not_found", "Unknown rating scale.", 404);
    }
  } catch (err) {
    return apiError("validation_error", err instanceof Error ? err.message : "Invalid scale input.", 400);
  }

  let savedSessionId: string | null = null;
  if (parsed.data.saveSession) {
    const { data: saved, error } = await supabase
      .from("scale_sessions")
      .insert({
        owner_id: viewer.id,
        case_id: parsed.data.caseId ?? null,
        tool_slug: slug,
        title: parsed.data.title || `${slug.toUpperCase()} assessment`,
        raw_score: result.rawScore,
        max_score: result.maxScore,
        severity_band: result.severityBand,
        interpretation: result.interpretation,
        responses_json: parsed.data.responses ?? { externalScore: parsed.data.externalScore },
        notes: parsed.data.notes,
      })
      .select("id")
      .single();
    if (error) return apiError("forbidden", "Could not save scale session (verify case ownership).", 403);
    savedSessionId = saved?.id ?? null;
  }

  return apiOk({ ...result, savedSessionId });
}
