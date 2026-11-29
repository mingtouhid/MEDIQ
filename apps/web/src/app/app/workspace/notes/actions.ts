"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type NoteState = { error?: string; ok?: boolean };

const noteSchema = z.object({
  title: z.string().trim().min(1, "Add a title.").max(200),
  body: z.string().max(20000, "Notes are limited to 20,000 characters."),
});

/** RLS (owner_id = auth.uid()) is the real guard; owner_id defaults to auth.uid() in the database. */
export async function createNote(_: NoteState, form: FormData): Promise<NoteState> {
  const parsed = noteSchema.safeParse({ title: form.get("title"), body: form.get("body") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  if (!supabase) return { error: "Saving is off in preview mode." };
  const { error } = await supabase.from("notes").insert(parsed.data);
  if (error) return { error: "The note could not be saved. Please try again." };
  revalidatePath("/app/workspace/notes");
  return { ok: true };
}

export async function updateNote(_: NoteState, form: FormData): Promise<NoteState> {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return { error: "Invalid note reference." };
  const parsed = noteSchema.safeParse({ title: form.get("title"), body: form.get("body") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: "Saving is off in preview mode." };
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return { error: "Please sign in again." };

  const { data, error } = await supabase
    .from("notes")
    .update({ title: parsed.data.title, body: parsed.data.body })
    .eq("id", id.data)
    .eq("owner_id", uid)
    .select("id")
    .maybeSingle();

  if (error || !data) return { error: "The note could not be updated. Please try again." };
  revalidatePath("/app/workspace/notes");
  return { ok: true };
}

export async function deleteNote(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase?.from("notes").delete().eq("id", id.data);
  revalidatePath("/app/workspace/notes");
}
