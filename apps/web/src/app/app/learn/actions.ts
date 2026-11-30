"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { calculateSm2Next } from "@/lib/learning/srs";
import { createClient } from "@/lib/supabase/server";

export type LearnActionState = { error?: string; ok?: string };

export async function createLearningGoalAction(_prev: LearnActionState, formData: FormData): Promise<LearnActionState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };

  const schema = z.object({
    title: z.string().trim().min(2, "Goal title required.").max(200),
    target_questions_wk: z.coerce.number().int().min(1).max(500),
    target_date: z.string().optional(),
  });
  const parsed = schema.safeParse({
    title: formData.get("title"),
    target_questions_wk: formData.get("target_questions_wk") || 25,
    target_date: String(formData.get("target_date") ?? "").trim() || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase.from("learning_goals").insert({
    owner_id: viewer.id,
    title: parsed.data.title,
    target_questions_wk: parsed.data.target_questions_wk,
    target_date: parsed.data.target_date || null,
  });
  if (error) return { error: error.message };

  revalidatePath("/app/learn");
  return { ok: "Revision goal saved." };
}

export async function toggleLearningGoalFormAction(formData: FormData): Promise<void> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return;
  const id = z.string().uuid().safeParse(formData.get("id"));
  const nextVal = formData.get("nextCompleted") === "true";
  if (!id.success) return;

  await supabase.from("learning_goals").update({ is_completed: nextVal }).eq("id", id.data);
  revalidatePath("/app/learn");
}

export async function createRevisionCardAction(_prev: LearnActionState, formData: FormData): Promise<LearnActionState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };

  const schema = z.object({
    front_prompt: z.string().trim().min(3).max(2000),
    back_answer: z.string().trim().min(3).max(4000),
  });
  const parsed = schema.safeParse({
    front_prompt: formData.get("front_prompt"),
    back_answer: formData.get("back_answer"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase.from("revision_items").insert({
    owner_id: viewer.id,
    front_prompt: parsed.data.front_prompt,
    back_answer: parsed.data.back_answer,
    source_kind: "custom",
  });
  if (error) return { error: error.message };

  revalidatePath("/app/learn/revision");
  revalidatePath("/app/learn");
  return { ok: "Flashcard added to spaced repetition queue." };
}

export async function reviewFlashcardFormAction(formData: FormData): Promise<void> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return;

  const id = z.string().uuid().safeParse(formData.get("id"));
  const quality = z.coerce.number().int().min(0).max(5).safeParse(formData.get("quality"));
  if (!id.success || !quality.success) return;

  const { data: card } = await supabase
    .from("revision_items")
    .select("ease_factor, interval_days, repetitions")
    .eq("id", id.data)
    .maybeSingle();

  if (!card) return;

  const next = calculateSm2Next({
    easeFactor: Number(card.ease_factor),
    intervalDays: card.interval_days,
    repetitions: card.repetitions,
    quality: quality.data as 0 | 1 | 2 | 3 | 4 | 5,
  });

  await supabase
    .from("revision_items")
    .update({
      ease_factor: next.easeFactor,
      interval_days: next.intervalDays,
      repetitions: next.repetitions,
      last_quality: quality.data,
      due_at: next.nextReviewAt.toISOString(),
      last_reviewed_at: new Date().toISOString(),
    })
    .eq("id", id.data);

  revalidatePath("/app/learn/revision");
  revalidatePath("/app/learn");
}

export async function toggleTopicStudiedAction(formData: FormData): Promise<void> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return;

  const topicId = z.string().uuid().safeParse(formData.get("topicId"));
  const slug = String(formData.get("slug") ?? "").trim();
  const completed = formData.get("completed") === "true";
  const addMinutes = z.coerce.number().int().min(1).max(180).safeParse(formData.get("minutes") || 10);
  if (!topicId.success) return;

  const { data: existing } = await supabase
    .from("learning_topics")
    .select("id, time_spent_seconds")
    .eq("user_id", viewer.id)
    .eq("topic_id", topicId.data)
    .maybeSingle();

  const addedSec = (addMinutes.success ? addMinutes.data : 10) * 60;
  if (existing) {
    await supabase
      .from("learning_topics")
      .update({
        completed,
        time_spent_seconds: existing.time_spent_seconds + addedSec,
        last_studied_at: new Date().toISOString(),
      })
      .eq("id", existing.id);
  } else {
    await supabase.from("learning_topics").insert({
      user_id: viewer.id,
      topic_id: topicId.data,
      completed,
      time_spent_seconds: addedSec,
    });
  }

  if (slug) revalidatePath(`/app/knowledge/${slug}`);
  revalidatePath("/app/learn");
}
