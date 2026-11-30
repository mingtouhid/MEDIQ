import type { NextRequest } from "next/server";
import { z } from "zod";
import { deidentifyText } from "@/lib/ai/deidentify";
import { evaluateVivaTurn } from "@/lib/ai/viva";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const turnSchema = z.object({
  answer: z.string().trim().min(5, "Enter a more detailed clinical response.").max(6000),
  requestHint: z.boolean().optional().default(false),
  completeSession: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const limited = enforceApiRateLimit(request, API_RATE_LIMITS.vivaTurn, viewer.id);
  if (!limited.ok) return limited.response;

  const sessionId = z.string().uuid().safeParse((await context.params).id);
  if (!sessionId.success) return apiError("validation_error", "Invalid session identifier.", 400);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return apiError("validation_error", "Invalid JSON payload.", 400);
  }
  const parsed = turnSchema.safeParse(raw);
  if (!parsed.success) return apiError("validation_error", parsed.error.issues[0].message, 400);

  const [{ data: session }, { data: turns }] = await Promise.all([
    supabase.from("viva_sessions").select("*").eq("id", sessionId.data).maybeSingle(),
    supabase.from("viva_turns").select("turn_index, speaker, content").eq("session_id", sessionId.data).order("turn_index"),
  ]);

  if (!session) return apiError("not_found", "Viva session not found.", 404);
  if (session.status === "completed") return apiError("validation_error", "This viva session is already completed.", 400);

  const cleanAnswer = deidentifyText(parsed.data.answer).sanitizedText;
  const nextTurnIdx = (turns?.length ?? 0) + 1;

  await supabase.from("viva_turns").insert({
    session_id: session.id,
    owner_id: viewer.id,
    turn_index: nextTurnIdx,
    speaker: "candidate",
    content: cleanAnswer,
  });

  const evalRes = await evaluateVivaTurn({
    supabase,
    userId: viewer.id,
    session,
    historyTurns: (turns ?? []) as Array<{ speaker: string; content: string }>,
    candidateAnswer: cleanAnswer,
    requestHint: parsed.data.requestHint,
    completeSession: parsed.data.completeSession,
  });

  const examinerText = `${evalRes.output.examiner_feedback}\n\nNext question: ${evalRes.output.follow_up_question}`;
  await supabase.from("viva_turns").insert({
    session_id: session.id,
    owner_id: viewer.id,
    turn_index: nextTurnIdx + 1,
    speaker: "examiner",
    content: examinerText,
    rubric_scores: evalRes.output.rubric_scores,
    hint_text: evalRes.output.hint ?? null,
    ai_run_id: evalRes.runId,
  });

  if (evalRes.output.session_complete) {
    await supabase
      .from("viva_sessions")
      .update({
        status: "completed",
        overall_rubric: evalRes.output.rubric_scores,
        final_feedback: evalRes.output.examiner_feedback,
        recommended_topics: evalRes.output.recommended_revision_topics,
        completed_at: new Date().toISOString(),
      })
      .eq("id", session.id);
  }

  return apiOk(evalRes);
}
