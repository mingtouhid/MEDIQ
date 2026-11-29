"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClinicalCaseRecord } from "@/lib/clinical/orchestrate";
import { caseCreateSchema, structuredIntakeSchema } from "@/lib/clinical/shared";
import { createClient } from "@/lib/supabase/server";

export type IntakeActionState = { error?: string };

export async function createClinicalCaseAction(
  _prev: IntakeActionState,
  formData: FormData,
): Promise<IntakeActionState> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return { error: "Sign in with a connected Supabase project to create clinical cases." };
  }
  if (!(await hasPermission("clinical.use"))) {
    return { error: "Clinical role permission is required." };
  }

  const intakeParsed = structuredIntakeSchema.safeParse({
    onset_duration: String(formData.get("onset_duration") ?? ""),
    mse_appearance_behaviour: String(formData.get("mse_appearance_behaviour") ?? ""),
    mse_speech: String(formData.get("mse_speech") ?? ""),
    mse_mood_affect: String(formData.get("mse_mood_affect") ?? ""),
    mse_thought: String(formData.get("mse_thought") ?? ""),
    mse_perception: String(formData.get("mse_perception") ?? ""),
    mse_cognition: String(formData.get("mse_cognition") ?? ""),
    mse_insight_judgement: String(formData.get("mse_insight_judgement") ?? ""),
    past_psychiatric_history: String(formData.get("past_psychiatric_history") ?? ""),
    medical_history: String(formData.get("medical_history") ?? ""),
    medication_history: String(formData.get("medication_history") ?? ""),
    substance_history: String(formData.get("substance_history") ?? ""),
    family_personal_history: String(formData.get("family_personal_history") ?? ""),
    vitals_summary: String(formData.get("vitals_summary") ?? ""),
    risk_suicidal_state: String(formData.get("risk_suicidal_state") ?? "not_assessed"),
    risk_aggression_state: String(formData.get("risk_aggression_state") ?? "not_assessed"),
    delirium_fluctuating_state: String(formData.get("delirium_fluctuating_state") ?? "not_assessed"),
    substance_intox_withdrawal_state: String(formData.get("substance_intox_withdrawal_state") ?? "not_assessed"),
    catatonia_signs_state: String(formData.get("catatonia_signs_state") ?? "not_assessed"),
  });

  if (!intakeParsed.success) {
    return { error: intakeParsed.error.issues[0].message };
  }

  const parsed = caseCreateSchema.safeParse({
    title: String(formData.get("title") ?? ""),
    care_setting: String(formData.get("care_setting") ?? "outpatient"),
    age_band: String(formData.get("age_band") ?? "adult"),
    sex_at_birth: String(formData.get("sex_at_birth") ?? "unspecified"),
    chief_complaint: String(formData.get("chief_complaint") ?? ""),
    narrative: String(formData.get("narrative") ?? ""),
    anonymisation_confirmed: formData.get("anonymisation_confirmed") === "on",
    structured_intake: intakeParsed.data,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  let caseId: string;
  try {
    const res = await createClinicalCaseRecord(supabase, viewer.id, parsed.data);
    caseId = res.caseId;
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not save clinical case." };
  }

  revalidatePath("/app/clinical");
  redirect(`/app/clinical/cases/${caseId}`);
}
