"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer, hasPermission } from "@/lib/auth";
import {
  pathwayDetailsSchema,
  pathwayMetadataSchema,
  splitNonEmptyLines,
} from "@/lib/clinical/pathway-admin";
import { createClient } from "@/lib/supabase/server";

export type PathwayAdminState = { error?: string; ok?: string };

function parseJsonField<T>(raw: FormDataEntryValue | null, label: string): { ok: true; value: T } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(String(raw ?? "[]")) as T };
  } catch {
    return { ok: false, error: `Invalid JSON in ${label}.` };
  }
}

export async function updatePathwayDraftAction(_prev: PathwayAdminState, formData: FormData): Promise<PathwayAdminState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };
  if (!(await hasPermission("content.edit"))) return { error: "content.edit permission in MFA aal2 session required." };

  const parsed = pathwayMetadataSchema.safeParse({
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

export async function updatePathwayDetailsAction(_prev: PathwayAdminState, formData: FormData): Promise<PathwayAdminState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return { error: "Sign in required." };
  if (!(await hasPermission("content.edit"))) return { error: "content.edit permission in MFA aal2 session required." };

  const redFlagsJson = parseJsonField(formData.get("red_flags_json"), "Red flags JSON");
  if (!redFlagsJson.ok) return { error: redFlagsJson.error };
  const branchesJson = parseJsonField(formData.get("decision_branches_json"), "Decision branches JSON");
  if (!branchesJson.ok) return { error: branchesJson.error };
  const investigationsJson = parseJsonField(formData.get("investigations_json"), "Investigations JSON");
  if (!investigationsJson.ok) return { error: investigationsJson.error };
  const managementJson = parseJsonField(formData.get("management_options_json"), "Management options JSON");
  if (!managementJson.ok) return { error: managementJson.error };
  const icdJson = parseJsonField(formData.get("linked_icd_json"), "Linked ICD-11 JSON");
  if (!icdJson.ok) return { error: icdJson.error };
  const refsJson = parseJsonField(formData.get("references_meta_json"), "References metadata JSON");
  if (!refsJson.ok) return { error: refsJson.error };

  const parsed = pathwayDetailsSchema.safeParse({
    pathwayId: formData.get("pathwayId"),
    entry_criteria: splitNonEmptyLines(String(formData.get("entry_criteria") ?? "")),
    initial_assessment: splitNonEmptyLines(String(formData.get("initial_assessment") ?? "")),
    monitoring: splitNonEmptyLines(String(formData.get("monitoring") ?? "")),
    escalation_criteria: splitNonEmptyLines(String(formData.get("escalation_criteria") ?? "")),
    red_flags: redFlagsJson.value,
    decision_branches: branchesJson.value,
    investigations: investigationsJson.value,
    management_options: managementJson.value,
    linked_icd_entities: icdJson.value,
    references_meta: refsJson.value,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid protocol details." };
  }

  const { error } = await supabase
    .from("clinical_pathways")
    .update({
      entry_criteria: parsed.data.entry_criteria,
      initial_assessment: parsed.data.initial_assessment,
      monitoring: parsed.data.monitoring,
      escalation_criteria: parsed.data.escalation_criteria,
      red_flags: parsed.data.red_flags,
      decision_branches: parsed.data.decision_branches,
      investigations: parsed.data.investigations,
      management_options: parsed.data.management_options,
      linked_icd_entities: parsed.data.linked_icd_entities,
      references_meta: parsed.data.references_meta,
    })
    .eq("id", parsed.data.pathwayId);

  if (error) {
    if (error.code === "42501") {
      return {
        error: "Database column update denied — ensure migration 20261213111500_pathway_editorial_grants.sql is applied.",
      };
    }
    return { error: error.message };
  }

  revalidatePath("/admin/pathways");
  revalidatePath("/app/clinical/pathways");
  return { ok: "Full pathway protocol, ICD-11 links and citations saved." };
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
