import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const attemptSchema = z.object({
  selectedOptionId: z.string().uuid("Select a valid option."),
  durationSeconds: z.number().int().min(0).max(7200).optional().default(0),
  mode: z.enum(["practice", "exam", "notebook"]).optional().default("practice"),
  addToRevisionOnMiss: z.boolean().optional().default(true),
});

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const { id } = await context.params;
  const qId = z.string().uuid("Invalid question identifier.").safeParse(id);
  if (!qId.success) return apiError("validation_error", qId.error.issues[0].message, 400);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return apiError("validation_error", "Invalid JSON body.", 400);
  }
  const parsed = attemptSchema.safeParse(raw);
  if (!parsed.success) return apiError("validation_error", parsed.error.issues[0].message, 400);

  const { data, error } = await supabase.rpc("submit_mcq_attempt", {
    p_question_id: qId.data,
    p_selected_option_id: parsed.data.selectedOptionId,
    p_duration_seconds: parsed.data.durationSeconds,
    p_mode: parsed.data.mode,
    p_add_incorrect_to_revision: parsed.data.addToRevisionOnMiss,
  });

  if (error) return apiError("validation_error", error.message, 400);
  return apiOk(data);
}
