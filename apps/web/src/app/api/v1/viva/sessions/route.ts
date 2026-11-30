import type { NextRequest } from "next/server";
import { z } from "zod";
import { deidentifyText } from "@/lib/ai/deidentify";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const createSessionSchema = z.object({
  mode: z.enum(["viva", "short_case", "long_case", "osce"]).default("viva"),
  category_slug: z.string().regex(/^[a-z0-9-]+$/).default("emergency-psychiatry"),
  difficulty: z.enum(["foundation", "postgraduate", "specialist"]).default("postgraduate"),
  title: z.string().trim().min(2).max(200),
  scenario_prompt: z.string().trim().min(10).max(5000),
  model_points: z.array(z.string().trim().max(300)).max(12).optional().default([]),
});

export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const limited = enforceApiRateLimit(request, API_RATE_LIMITS.search, viewer.id);
  if (!limited.ok) return limited.response;

  const { data, error } = await supabase
    .from("viva_sessions")
    .select("*")
    .order("started_at", { ascending: false })
    .limit(30);

  if (error) return apiError("internal_error", "Could not load viva sessions.", 500);
  return apiOk({ sessions: data ?? [] });
}

export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const limited = enforceApiRateLimit(request, API_RATE_LIMITS.vivaTurn, viewer.id);
  if (!limited.ok) return limited.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return apiError("validation_error", "Invalid JSON payload.", 400);
  }
  const parsed = createSessionSchema.safeParse(raw);
  if (!parsed.success) return apiError("validation_error", parsed.error.issues[0].message, 400);

  const cleanTitle = deidentifyText(parsed.data.title).sanitizedText;
  const cleanPrompt = deidentifyText(parsed.data.scenario_prompt).sanitizedText;

  const { data: session, error } = await supabase
    .from("viva_sessions")
    .insert({
      owner_id: viewer.id,
      mode: parsed.data.mode,
      category_slug: parsed.data.category_slug,
      difficulty: parsed.data.difficulty,
      title: cleanTitle,
      scenario_prompt: cleanPrompt,
      model_points: parsed.data.model_points,
      status: "active",
    })
    .select("*")
    .single();

  if (error || !session) return apiError("internal_error", "Could not start viva session.", 500);

  const openingQuestion =
    parsed.data.mode === "osce"
      ? `OSCE Examiner: Please outline your opening structured clinical approach, safety priorities and key communication steps for: "${cleanPrompt}"`
      : `Viva Examiner (${parsed.data.difficulty}): Present your initial diagnostic approach, key differential priorities and immediate safety/investigation plan for this case: "${cleanPrompt}"`;

  await supabase.from("viva_turns").insert({
    session_id: session.id,
    owner_id: viewer.id,
    turn_index: 1,
    speaker: "examiner",
    content: openingQuestion,
  });

  return apiOk({ session }, { status: 201 });
}
