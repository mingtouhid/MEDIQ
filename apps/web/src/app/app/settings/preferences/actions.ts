"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type PreferencesState = { error?: string; ok?: boolean };

const schema = z.object({
  default_knowledge_mode: z.enum(["clinical", "academic"]),
  compact_density: z.boolean(),
  confirm_before_ai: z.boolean(),
});

export async function updatePreferences(_: PreferencesState, form: FormData): Promise<PreferencesState> {
  const parsed = schema.safeParse({
    default_knowledge_mode: form.get("default_knowledge_mode"),
    compact_density: form.get("compact_density") === "on",
    confirm_before_ai: form.get("confirm_before_ai") === "on",
  });
  if (!parsed.success) return { error: "Select a valid preference option." };

  const supabase = await createClient();
  if (!supabase) return { error: "Saving is off in preview mode." };
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return { error: "Please sign in again." };

  const { error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: uid, ...parsed.data }, { onConflict: "user_id" });

  if (error) return { error: "Preferences could not be saved. Please try again." };
  revalidatePath("/app/settings/preferences");
  return { ok: true };
}
