"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { BOOKMARK_KINDS } from "@/lib/workspace/bookmarks";

const toggleSchema = z.object({
  kind: z.enum(BOOKMARK_KINDS),
  ref: z.string().trim().min(1).max(500),
  label: z.string().trim().min(1).max(200),
  revalidateTarget: z.string().optional(),
});

export type ToggleBookmarkResult = { saved: boolean; error?: string };

export async function toggleBookmark(input: {
  kind: (typeof BOOKMARK_KINDS)[number];
  ref: string;
  label: string;
  revalidateTarget?: string;
}): Promise<ToggleBookmarkResult> {
  const parsed = toggleSchema.safeParse(input);
  if (!parsed.success) return { saved: false, error: "Invalid bookmark details." };

  const supabase = await createClient();
  if (!supabase) return { saved: false, error: "Bookmarks are off in preview mode." };
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return { saved: false, error: "Sign in to save bookmarks." };

  const { kind, ref, label, revalidateTarget } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from("bookmarks")
    .select("id")
    .eq("owner_id", uid)
    .eq("kind", kind)
    .eq("ref", ref)
    .maybeSingle();

  if (lookupError) return { saved: false, error: "Could not check bookmark status." };

  if (existing) {
    const { error } = await supabase.from("bookmarks").delete().eq("id", existing.id).eq("owner_id", uid);
    if (error) return { saved: true, error: "Could not remove bookmark." };
    revalidatePath("/app/workspace/bookmarks");
    if (revalidateTarget?.startsWith("/app/")) revalidatePath(revalidateTarget);
    return { saved: false };
  }

  const { error } = await supabase.from("bookmarks").insert({ kind, ref, label });
  if (error) return { saved: false, error: "Could not save bookmark." };
  revalidatePath("/app/workspace/bookmarks");
  if (revalidateTarget?.startsWith("/app/")) revalidatePath(revalidateTarget);
  return { saved: true };
}

export async function removeBookmark(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  if (!supabase) return;
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return;
  await supabase.from("bookmarks").delete().eq("id", id.data).eq("owner_id", uid);
  revalidatePath("/app/workspace/bookmarks");
}
