"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type CodingActionState = { error?: string; ok?: string };

const sessionSchema = z.object({
  title: z.string().trim().min(1, "Add a session title.").max(200),
  releaseId: z.enum(["2026-01", "2025-01", "2024-01"]),
  notes: z.string().max(5000).optional(),
});

const saveResultSchema = z.object({
  sessionId: z.string().min(1),
  newSessionTitle: z.string().trim().max(200).optional(),
  releaseId: z.enum(["2026-01", "2025-01", "2024-01"]),
  entityKey: z.string().regex(/^\d{1,12}(\/(unspecified|other))?$/, "Invalid ICD-11 entity key."),
  entityUri: z.string().trim().min(5).max(500),
  foundationUri: z.string().trim().max(500).optional(),
  code: z.string().trim().max(80).optional(),
  title: z.string().trim().min(1).max(300),
  postcoordinationJson: z.string().max(4000).optional(),
  clusterCode: z.string().trim().max(200).optional(),
  clinicianVerified: z.boolean(),
  sourceKind: z.enum(["official", "test"]),
});

export async function createCodingSession(_: CodingActionState, form: FormData): Promise<CodingActionState> {
  const parsed = sessionSchema.safeParse({
    title: form.get("title"),
    releaseId: form.get("releaseId") || "2026-01",
    notes: form.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: "Coding sessions are off in preview mode." };
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return { error: "Sign in to save coding sessions." };

  const { error } = await supabase.from("icd_coding_sessions").insert({
    owner_id: uid,
    release_id: parsed.data.releaseId,
    title: parsed.data.title,
    notes: parsed.data.notes ?? "",
  });
  if (error) return { error: "Could not create coding session." };

  revalidatePath("/app/icd/sessions");
  return { ok: "Coding session created." };
}

export async function saveCodeToSession(_: CodingActionState, form: FormData): Promise<CodingActionState> {
  const parsed = saveResultSchema.safeParse({
    sessionId: form.get("sessionId"),
    newSessionTitle: form.get("newSessionTitle") || undefined,
    releaseId: form.get("releaseId") || "2026-01",
    entityKey: form.get("entityKey"),
    entityUri: form.get("entityUri"),
    foundationUri: form.get("foundationUri") || undefined,
    code: form.get("code") || undefined,
    title: form.get("title"),
    postcoordinationJson: form.get("postcoordinationJson") || undefined,
    clusterCode: form.get("clusterCode") || undefined,
    clinicianVerified: form.get("clinicianVerified") === "on",
    sourceKind: form.get("sourceKind") === "official" ? "official" : "test",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: "Saving is off in preview mode." };
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return { error: "Sign in to save coding results." };

  let postcoordination: Record<string, unknown> = {};
  if (parsed.data.postcoordinationJson) {
    try {
      const obj = JSON.parse(parsed.data.postcoordinationJson) as unknown;
      if (obj && typeof obj === "object" && !Array.isArray(obj)) {
        postcoordination = obj as Record<string, unknown>;
      }
    } catch {
      return { error: "Invalid postcoordination selection data." };
    }
  }

  let targetSessionId = parsed.data.sessionId;
  if (targetSessionId === "__new__") {
    const newTitle = parsed.data.newSessionTitle?.trim() || `Coding session (${parsed.data.code || parsed.data.title.slice(0, 40)})`;
    const { data: created, error: createErr } = await supabase
      .from("icd_coding_sessions")
      .insert({
        owner_id: uid,
        release_id: parsed.data.releaseId,
        title: newTitle.slice(0, 200),
      })
      .select("id")
      .single();
    if (createErr || !created) return { error: "Could not create coding session." };
    targetSessionId = created.id;
  } else {
    const validUuid = z.uuid().safeParse(targetSessionId);
    if (!validUuid.success) return { error: "Choose a valid coding session." };
    const { data: owned } = await supabase
      .from("icd_coding_sessions")
      .select("id")
      .eq("id", validUuid.data)
      .eq("owner_id", uid)
      .maybeSingle();
    if (!owned) return { error: "Coding session not found." };
  }

  const { error } = await supabase.from("icd_coding_results").insert({
    session_id: targetSessionId,
    owner_id: uid,
    release_id: parsed.data.releaseId,
    language: "en",
    entity_key: parsed.data.entityKey,
    entity_uri: parsed.data.entityUri,
    foundation_uri: parsed.data.foundationUri ?? null,
    code: parsed.data.code ?? null,
    title: parsed.data.title,
    postcoordination,
    cluster_code: parsed.data.clusterCode ?? null,
    clinician_verified: parsed.data.clinicianVerified,
    source_kind: parsed.data.sourceKind,
  });

  if (error) return { error: "Could not save ICD-11 code to session." };
  revalidatePath("/app/icd/sessions");
  return { ok: "Saved to coding session." };
}

export async function toggleResultVerified(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  const next = form.get("next") === "true";
  if (!id.success) return;

  const supabase = await createClient();
  if (!supabase) return;
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return;

  await supabase
    .from("icd_coding_results")
    .update({ clinician_verified: next })
    .eq("id", id.data)
    .eq("owner_id", uid);
  revalidatePath("/app/icd/sessions");
}

export async function deleteCodingResult(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  if (!supabase) return;
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return;
  await supabase.from("icd_coding_results").delete().eq("id", id.data).eq("owner_id", uid);
  revalidatePath("/app/icd/sessions");
}

export async function deleteCodingSession(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  if (!supabase) return;
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return;
  await supabase.from("icd_coding_sessions").delete().eq("id", id.data).eq("owner_id", uid);
  revalidatePath("/app/icd/sessions");
}
