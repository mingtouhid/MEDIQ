"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ProfileState = { error?: string; ok?: boolean };

const schema = z.object({
  display_name: z.string().trim().min(2, "Enter the name you want shown.").max(80),
  institution: z.string().trim().max(120).optional(),
  training_year: z.coerce.number().int().min(1).max(6).optional(),
  interests: z.array(z.string().max(40)).max(12),
});

/** Only the columns the database lets users change (see the foundation migration's column grants). */
export async function updateProfile(_: ProfileState, form: FormData): Promise<ProfileState> {
  const parsed = schema.safeParse({
    display_name: form.get("display_name"),
    institution: form.get("institution") || undefined,
    training_year: form.get("training_year") || undefined,
    interests: form.getAll("interests"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  if (!supabase) return { error: "Saving is off in preview mode." };
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return { error: "Please sign in again." };

  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: parsed.data.display_name,
      institution: parsed.data.institution ?? null,
      training_year: parsed.data.training_year ?? null,
      interests: parsed.data.interests,
    })
    .eq("id", uid);
  if (error) return { error: "Your profile could not be saved. Please try again." };
  revalidatePath("/app", "layout");
  return { ok: true };
}
