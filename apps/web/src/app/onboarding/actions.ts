"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type OnboardingState = { error?: string };

const schema = z.object({
  display_name: z.string().trim().min(2, "Enter the name you want shown.").max(80),
  roles: z.array(z.enum(["resident", "specialist"])).min(1, "Choose at least one role."),
  specialty: z.literal("psychiatry"),
  training_year: z.coerce.number().int().min(1).max(6).optional(),
  institution: z.string().trim().max(120).optional(),
  preferred_language: z.enum(["en"]),
  interests: z.array(z.string().max(40)).max(12),
  consent_privacy: z.literal("on", { error: "You need to accept the privacy notice to continue." }),
  consent_no_identifiers: z.literal("on", { error: "Please confirm you will not enter patient identifiers." }),
  consent_product_emails: z.literal("on").optional(),
});

export async function completeOnboarding(_: OnboardingState, form: FormData): Promise<OnboardingState> {
  const parsed = schema.safeParse({
    display_name: form.get("display_name"),
    roles: form.getAll("roles"),
    specialty: form.get("specialty"),
    training_year: form.get("training_year") || undefined,
    institution: form.get("institution") || undefined,
    preferred_language: form.get("preferred_language"),
    interests: form.getAll("interests"),
    consent_privacy: form.get("consent_privacy") ?? undefined,
    consent_no_identifiers: form.get("consent_no_identifiers") ?? undefined,
    consent_product_emails: form.get("consent_product_emails") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  if (!supabase) return { error: "Onboarding is off in preview mode." };

  // One database function does the whole step in a transaction and only lets
  // users give themselves the self-service roles (resident/specialist).
  const { error } = await supabase.rpc("complete_onboarding", {
    p_display_name: d.display_name,
    p_roles: d.roles,
    p_specialty: d.specialty,
    p_training_year: d.roles.includes("resident") ? (d.training_year ?? null) : null,
    p_institution: d.institution ?? null,
    p_preferred_language: d.preferred_language,
    p_interests: d.interests,
    p_consents: {
      privacy_notice: true,
      no_patient_identifiers: true,
      product_emails: d.consent_product_emails === "on",
    },
  });
  if (error) return { error: "We could not save your details. Please try again." };
  redirect("/app");
}
