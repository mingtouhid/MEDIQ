"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ErasureState = { error?: string; ok?: boolean };

export async function requestErasure(_: ErasureState, form: FormData): Promise<ErasureState> {
  if (form.get("confirm") !== "DELETE") return { error: "Type DELETE to confirm." };
  const reason = z.string().max(500).optional().safeParse(form.get("reason") || undefined);
  const supabase = await createClient();
  if (!supabase) return { error: "Requests are off in preview mode." };
  const { error } = await supabase.rpc("create_data_request", { p_kind: "erasure", p_reason: reason.success ? (reason.data ?? null) : null });
  if (error) return { error: "The request could not be recorded. Please try again." };
  revalidatePath("/app/settings/privacy");
  return { ok: true };
}
