"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type PathwayAdminState = { error?: string; ok?: string };

export async function updatePathwayDraftAction(_prev: PathwayAdminState, formData: FormData): Promise<PathwayAdminState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };
  if (!(await hasPermission("content.edit"))) return { error: "content.edit permission in MFA aal2 session required." };

  const schema = z.object({
    pathwayId: z.string().uuid(),
    title: z.string().trim().min(2).max(160),
    summary: z.string().trim().min(10).max(800),
    severity_tier: z.enum(["emergency", "urgent", "specialist"]),
  });
  const parsed = schema.safeParse({
    pathwayId: formData.get("pathwayId"),
    title: formData.get("title"),
    summary: formData.get("summary"),
    severity_tier: formData.get("severity_tier"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase
    .from("clinical_pathways")
    .update({
      title: parsed.data.title,
      summary: parsed.data.summary,
      severity_tier: parsed.data.severity_tier,
    })
    .eq("id", parsed.data.pathwayId);

  if (error) return { error: error.message };
  revalidatePath("/admin/pathways");
  return { ok: "Pathway metadata saved." };
}

export async function submitPathwayAction(_prev: PathwayAdminState, formData: FormData): Promise<PathwayAdminState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };

  const pathwayId = z.string().uuid().safeParse(formData.get("pathwayId"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  if (!pathwayId.success) return { error: "Invalid pathway ID." };

  const { error } = await supabase.rpc("editor_submit_pathway", {
    p_pathway_id: pathwayId.data,
    p_note: note,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/pathways");
  return { ok: "Pathway submitted for specialist approval." };
}

export async function reviewPathwayAction(_prev: PathwayAdminState, formData: FormData): Promise<PathwayAdminState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };

  const pathwayId = z.string().uuid().safeParse(formData.get("pathwayId"));
  const decision = z.enum(["draft", "approved", "published", "archived"]).safeParse(formData.get("decision"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  if (!pathwayId.success || !decision.success) return { error: "Invalid review request." };

  const { error } = await supabase.rpc("editor_review_pathway", {
    p_pathway_id: pathwayId.data,
    p_to_status: decision.data,
    p_note: note,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/pathways");
  revalidatePath("/app/clinical/pathways");
  return { ok: `Pathway transitioned to ${decision.data}.` };
}

export async function reopenPathwayAction(_prev: PathwayAdminState, formData: FormData): Promise<PathwayAdminState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };

  const pathwayId = z.string().uuid().safeParse(formData.get("pathwayId"));
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  if (!pathwayId.success) return { error: "Invalid pathway ID." };

  const { error } = await supabase.rpc("editor_reopen_pathway", {
    p_pathway_id: pathwayId.data,
    p_note: note,
  });
  if (error) return { error: error.message };

  revalidatePath("/admin/pathways");
  revalidatePath("/app/clinical/pathways");
  return { ok: "Pathway reopened as new draft version (removed from live RAG until republished)." };
}
