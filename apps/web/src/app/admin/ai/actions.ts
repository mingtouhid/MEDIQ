"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type AiAdminState = { error?: string; ok?: string };

export async function setDefaultClinicalModelAction(_prev: AiAdminState, formData: FormData): Promise<AiAdminState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };
  if (!(await hasPermission("ai.manage"))) return { error: "Platform administrator MFA (aal2) session required." };

  const modelId = z.string().min(2).max(160).safeParse(formData.get("modelId"));
  if (!modelId.success) return { error: "Invalid model identifier." };

  const { error } = await supabase.rpc("admin_set_default_clinical_model", { p_model_id: modelId.data });
  if (error) return { error: error.message };

  revalidatePath("/admin/ai");
  return { ok: `Default clinical high-acuity model switched to ${modelId.data}.` };
}

export async function updateModelGovernanceAction(_prev: AiAdminState, formData: FormData): Promise<AiAdminState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };
  if (!(await hasPermission("ai.manage"))) return { error: "Platform administrator MFA (aal2) session required." };

  const schema = z.object({
    id: z.string().min(2).max(160),
    clinical_eval_status: z.enum(["pending_evaluation", "approved_low_risk", "approved_clinical", "deprecated"]),
    fallback_model_id: z.string().max(160).optional(),
    is_enabled: z.boolean(),
    allow_fallback_in_high_risk: z.boolean(),
  });
  const parsed = schema.safeParse({
    id: formData.get("id"),
    clinical_eval_status: formData.get("clinical_eval_status"),
    fallback_model_id: String(formData.get("fallback_model_id") ?? "").trim() || undefined,
    is_enabled: formData.get("is_enabled") === "on",
    allow_fallback_in_high_risk: formData.get("allow_fallback_in_high_risk") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase
    .from("model_registry")
    .update({
      clinical_eval_status: parsed.data.clinical_eval_status,
      fallback_model_id: parsed.data.fallback_model_id ?? null,
      is_enabled: parsed.data.is_enabled,
      allow_fallback_in_high_risk: parsed.data.allow_fallback_in_high_risk,
    })
    .eq("id", parsed.data.id);

  if (error) return { error: error.message };
  revalidatePath("/admin/ai");
  return { ok: `Updated governance configuration for ${parsed.data.id}.` };
}

export async function resolveSafetyEventAction(formData: FormData): Promise<void> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return;
  if (!(await hasPermission("ai.manage"))) return;

  const eventId = z.string().uuid().safeParse(formData.get("eventId"));
  const status = z.enum(["open", "acknowledged", "resolved"]).safeParse(formData.get("resolution_status"));
  if (!eventId.success || !status.success) return;

  await supabase
    .from("safety_events")
    .update({ resolution_status: status.data, reviewed_by: viewer.id })
    .eq("id", eventId.data);

  revalidatePath("/admin/ai");
}
