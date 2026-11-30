"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { deidentifyText } from "@/lib/ai/deidentify";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ToolSaveState = { error?: string; ok?: string };

export async function saveToolSessionAction(_prev: ToolSaveState, formData: FormData): Promise<ToolSaveState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return { error: "Sign in required to save assessments." };
  }

  const schema = z.object({
    toolSlug: z.string().regex(/^[a-z0-9-]+$/),
    caseId: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(2).max(200),
    interpretation: z.string().trim().min(2).max(3000),
    severityBand: z.string().trim().max(120).optional().nullable(),
    rawScore: z.number().optional().nullable(),
    maxScore: z.number().optional().nullable(),
    responsesJson: z.string().max(15000).optional(),
    notes: z.string().trim().max(4000).optional().default(""),
  });

  const rawScoreStr = String(formData.get("rawScore") ?? "").trim();
  const maxScoreStr = String(formData.get("maxScore") ?? "").trim();
  const caseIdStr = String(formData.get("caseId") ?? "").trim();

  const parsed = schema.safeParse({
    toolSlug: formData.get("toolSlug"),
    caseId: caseIdStr || null,
    title: formData.get("title"),
    interpretation: formData.get("interpretation"),
    severityBand: String(formData.get("severityBand") ?? "").trim() || null,
    rawScore: rawScoreStr ? Number(rawScoreStr) : null,
    maxScore: maxScoreStr ? Number(maxScoreStr) : null,
    responsesJson: String(formData.get("responsesJson") ?? "{}"),
    notes: String(formData.get("notes") ?? ""),
  });

  if (!parsed.success) return { error: parsed.error.issues[0].message };

  let responses: unknown = {};
  try {
    responses = JSON.parse(parsed.data.responsesJson || "{}");
  } catch {
    responses = {};
  }

  const { error } = await supabase.from("scale_sessions").insert({
    owner_id: viewer.id,
    case_id: parsed.data.caseId ?? null,
    tool_slug: parsed.data.toolSlug,
    title: deidentifyText(parsed.data.title).sanitizedText,
    raw_score: parsed.data.rawScore ?? null,
    max_score: parsed.data.maxScore ?? null,
    severity_band: parsed.data.severityBand ?? null,
    interpretation: deidentifyText(parsed.data.interpretation).sanitizedText,
    responses_json: responses,
    notes: deidentifyText(parsed.data.notes).sanitizedText,
  });

  if (error) return { error: error.message };
  revalidatePath("/app/tools");
  return { ok: "Saved deterministically to your private Tools history." };
}

export async function deleteToolSessionAction(formData: FormData): Promise<void> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return;
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return;

  await supabase.from("scale_sessions").delete().eq("id", id.data);
  revalidatePath("/app/tools");
}
