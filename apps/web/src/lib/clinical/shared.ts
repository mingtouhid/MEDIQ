import { z } from "zod";
import type { FindingStateKey } from "@/components/ui/finding-state";

export const CASE_SETTINGS = [
  { value: "outpatient", label: "Outpatient clinic" },
  { value: "inpatient", label: "Inpatient ward" },
  { value: "emergency", label: "Emergency / crisis" },
  { value: "consultation_liaison", label: "Consultation–liaison" },
  { value: "telepsychiatry", label: "Telepsychiatry" },
] as const;

export const AGE_BANDS = [
  { value: "child_adolescent", label: "Child / adolescent (< 18 y)" },
  { value: "young_adult", label: "Young adult (18–29 y)" },
  { value: "adult", label: "Adult (30–64 y)" },
  { value: "older_adult", label: "Older adult (65+ y)" },
  { value: "unspecified", label: "Unspecified age band" },
] as const;

export const SEX_OPTIONS = [
  { value: "unspecified", label: "Unspecified" },
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "intersex", label: "Intersex" },
] as const;

export const FINDING_DOMAINS = [
  { value: "history", label: "Psychiatric & medical history" },
  { value: "mse", label: "Mental Status Examination" },
  { value: "physical_vitals", label: "Vitals & physical signs" },
  { value: "investigations", label: "Investigations & labs" },
  { value: "medication", label: "Medication exposure" },
  { value: "substance", label: "Substance use history" },
  { value: "risk", label: "Risk assessment" },
  { value: "functional", label: "Social & functional baseline" },
  { value: "other", label: "Other clinical context" },
] as const;

export type FindingDomain = (typeof FINDING_DOMAINS)[number]["value"];
export type CaseFindingState = "present" | "absent" | "unknown" | "not_assessed" | "contradictory";
export type FindingProvenance =
  | "clinician_entered"
  | "narrative_extracted"
  | "retrieved_source"
  | "ai_interpretation"
  | "clinician_confirmed";

export const PROVENANCE_TO_CHIP: Record<FindingProvenance, FindingStateKey> = {
  clinician_entered: "clinician_confirmed",
  clinician_confirmed: "clinician_confirmed",
  narrative_extracted: "retrieved_source",
  retrieved_source: "retrieved_source",
  ai_interpretation: "ai_interpretation",
};

export const DOC_TYPES = [
  { value: "psychiatric_history", label: "Psychiatric history" },
  { value: "mse", label: "Mental Status Examination (MSE)" },
  { value: "diagnostic_formulation", label: "Diagnostic formulation" },
  { value: "progress_note", label: "Progress note" },
  { value: "admission_assessment", label: "Admission assessment" },
  { value: "risk_assessment", label: "Risk assessment" },
  { value: "treatment_plan", label: "Treatment plan" },
  { value: "discharge_summary", label: "Discharge summary" },
  { value: "referral_note", label: "Referral note" },
  { value: "clinical_handover", label: "Clinical handover (ISBAR)" },
] as const;

export type ClinicalDocType = (typeof DOC_TYPES)[number]["value"];

/** The 12 Psychiatry pathways required in Blueprint §24. */
export const PSYCHIATRY_PATHWAY_DIRECTORY = [
  { slug: "first-episode-psychosis", title: "First-episode psychosis (FEP)", tier: "urgent" },
  { slug: "acute-mania", title: "Acute mania", tier: "urgent" },
  { slug: "severe-depression", title: "Severe depressive episode", tier: "urgent" },
  { slug: "suicidal-behaviour", title: "Suicidal behaviour and risk assessment", tier: "emergency" },
  { slug: "acute-agitation", title: "Acute agitation", tier: "emergency" },
  { slug: "delirium", title: "Delirium", tier: "emergency" },
  { slug: "alcohol-withdrawal", title: "Alcohol withdrawal", tier: "emergency" },
  { slug: "opioid-withdrawal", title: "Opioid withdrawal", tier: "urgent" },
  { slug: "catatonia", title: "Catatonia", tier: "emergency" },
  { slug: "neuroleptic-malignant-syndrome", title: "Neuroleptic malignant syndrome (NMS)", tier: "emergency" },
  { slug: "serotonin-syndrome", title: "Serotonin syndrome", tier: "emergency" },
  { slug: "lithium-toxicity", title: "Lithium toxicity", tier: "emergency" },
] as const;

export const structuredIntakeSchema = z.object({
  onset_duration: z.string().trim().max(400).optional().default(""),
  mse_appearance_behaviour: z.string().trim().max(600).optional().default(""),
  mse_speech: z.string().trim().max(400).optional().default(""),
  mse_mood_affect: z.string().trim().max(400).optional().default(""),
  mse_thought: z.string().trim().max(600).optional().default(""),
  mse_perception: z.string().trim().max(500).optional().default(""),
  mse_cognition: z.string().trim().max(500).optional().default(""),
  mse_insight_judgement: z.string().trim().max(400).optional().default(""),
  past_psychiatric_history: z.string().trim().max(1000).optional().default(""),
  medical_history: z.string().trim().max(1000).optional().default(""),
  medication_history: z.string().trim().max(1000).optional().default(""),
  substance_history: z.string().trim().max(800).optional().default(""),
  family_personal_history: z.string().trim().max(800).optional().default(""),
  vitals_summary: z.string().trim().max(400).optional().default(""),
  risk_suicidal_state: z.enum(["present", "absent", "unknown", "not_assessed", "contradictory"]).default("not_assessed"),
  risk_aggression_state: z.enum(["present", "absent", "unknown", "not_assessed", "contradictory"]).default("not_assessed"),
  delirium_fluctuating_state: z.enum(["present", "absent", "unknown", "not_assessed", "contradictory"]).default("not_assessed"),
  substance_intox_withdrawal_state: z.enum(["present", "absent", "unknown", "not_assessed", "contradictory"]).default("not_assessed"),
  catatonia_signs_state: z.enum(["present", "absent", "unknown", "not_assessed", "contradictory"]).default("not_assessed"),
});

export type StructuredIntake = z.infer<typeof structuredIntakeSchema>;

export const caseCreateSchema = z.object({
  title: z.string().trim().min(2, "Case title is required.").max(200),
  care_setting: z.enum(["outpatient", "inpatient", "emergency", "consultation_liaison", "telepsychiatry"]).default("outpatient"),
  age_band: z.enum(["child_adolescent", "young_adult", "adult", "older_adult", "unspecified"]).default("adult"),
  sex_at_birth: z.enum(["female", "male", "intersex", "unspecified"]).default("unspecified"),
  chief_complaint: z.string().trim().max(500).default(""),
  narrative: z.string().trim().max(30000).default(""),
  anonymisation_confirmed: z.boolean().refine((v) => v === true, "Confirm no patient identifiers are included."),
  structured_intake: structuredIntakeSchema.optional().default(() => structuredIntakeSchema.parse({})),
});

export type InitialFindingDraft = {
  domain: FindingDomain;
  label: string;
  state: CaseFindingState;
  provenance: FindingProvenance;
  evidence_excerpt: string | null;
  clinician_confirmed: boolean;
};

/**
 * Converts structured intake fields into explicit 5-state findings.
 * Crucially, unchecked/blank domains become `not_assessed` rather than `absent`.
 */
export function buildInitialFindingsFromIntake(
  chiefComplaint: string,
  intake: StructuredIntake,
): InitialFindingDraft[] {
  const out: InitialFindingDraft[] = [];

  if (chiefComplaint.trim()) {
    out.push({
      domain: "history",
      label: `Presenting complaint: ${chiefComplaint.trim().slice(0, 140)}`,
      state: "present",
      provenance: "clinician_entered",
      evidence_excerpt: chiefComplaint.trim().slice(0, 500),
      clinician_confirmed: true,
    });
  }

  const textMappings: Array<{ value: string; domain: FindingDomain; label: string }> = [
    { value: intake.mse_cognition, domain: "mse", label: "Cognitive & orientation assessment" },
    { value: intake.mse_perception, domain: "mse", label: "Perceptual assessment (hallucinations / illusions)" },
    { value: intake.mse_thought, domain: "mse", label: "Thought form & content assessment" },
    { value: intake.medication_history, domain: "medication", label: "Medication & recent exposure history" },
    { value: intake.substance_history, domain: "substance", label: "Substance-use timeline" },
    { value: intake.medical_history, domain: "history", label: "Comorbid medical & neurological history" },
    { value: intake.vitals_summary, domain: "physical_vitals", label: "Vital signs & physical screen" },
  ];

  for (const item of textMappings) {
    const trimmed = item.value.trim();
    out.push({
      domain: item.domain,
      label: item.label,
      state: trimmed ? "present" : "not_assessed",
      provenance: "clinician_entered",
      evidence_excerpt: trimmed ? trimmed.slice(0, 500) : null,
      clinician_confirmed: Boolean(trimmed),
    });
  }

  const triagedFlags: Array<{ state: CaseFindingState; domain: FindingDomain; label: string }> = [
    { state: intake.risk_suicidal_state, domain: "risk", label: "Active suicidal ideation / plan / recent self-harm" },
    { state: intake.risk_aggression_state, domain: "risk", label: "Acute agitation or risk of violence" },
    { state: intake.delirium_fluctuating_state, domain: "mse", label: "Acute fluctuating attention / awareness (delirium screen)" },
    { state: intake.substance_intox_withdrawal_state, domain: "substance", label: "Active intoxication or withdrawal features" },
    { state: intake.catatonia_signs_state, domain: "mse", label: "Catatonic psychomotor signs (stupor, mutism, posturing, rigidity)" },
  ];

  for (const flag of triagedFlags) {
    out.push({
      domain: flag.domain,
      label: flag.label,
      state: flag.state,
      provenance: "clinician_entered",
      evidence_excerpt: null,
      clinician_confirmed: flag.state === "present" || flag.state === "absent",
    });
  }

  return out;
}

export type DraftDocInput = {
  title: string;
  ageBand: string;
  sexAtBirth: string;
  careSetting: string;
  chiefComplaint: string;
  narrative: string;
  structuredIntake: Partial<StructuredIntake>;
  problemRepresentation?: string | null;
  findings: Array<{ domain: string; label: string; state: CaseFindingState; evidence_excerpt?: string | null }>;
  differentials: Array<{ category: string; diagnosis_name: string; icd_code?: string | null; urgency: string }>;
  investigations: Array<{ name: string; urgency: string; status: string }>;
  plans: Array<{ title: string; consideration_text: string; clinician_decision: string }>;
};

/**
 * Deterministic structured document scaffold strictly bounded by recorded case facts.
 * Always enters the database as `draft` until a clinician accepts it.
 */
export function buildStructuredDocumentDraft(input: DraftDocInput, docType: ClinicalDocType): string {
  const docLabel = DOC_TYPES.find((d) => d.value === docType)?.label ?? docType;
  const presentFindings = input.findings.filter((f) => f.state === "present");
  const absentFindings = input.findings.filter((f) => f.state === "absent");
  const unassessedFindings = input.findings.filter((f) => f.state === "not_assessed" || f.state === "unknown");
  const contradictions = input.findings.filter((f) => f.state === "contradictory");

  const lines: string[] = [
    `# DRAFT — ${docLabel}`,
    `> **Status:** Unverified Clinical Draft (requires qualified clinician review before acceptance).`,
    "",
    `**Case:** ${input.title}  `,
    `**Context:** ${input.careSetting} · Age band: ${input.ageBand} · Sex at birth: ${input.sexAtBirth}`,
    "",
  ];

  if (input.chiefComplaint) {
    lines.push("## Presenting problem", input.chiefComplaint, "");
  }

  if (docType === "mse" || docType === "admission_assessment" || docType === "psychiatric_history") {
    const s = input.structuredIntake;
    lines.push(
      "## Mental Status & History Summary (Recorded Fields Only)",
      `- **Appearance & behaviour:** ${s.mse_appearance_behaviour || "Not recorded"}`,
      `- **Speech:** ${s.mse_speech || "Not recorded"}`,
      `- **Mood & affect:** ${s.mse_mood_affect || "Not recorded"}`,
      `- **Thought form & content:** ${s.mse_thought || "Not recorded"}`,
      `- **Perception:** ${s.mse_perception || "Not recorded"}`,
      `- **Cognition & orientation:** ${s.mse_cognition || "Not recorded"}`,
      `- **Insight & judgement:** ${s.mse_insight_judgement || "Not recorded"}`,
      `- **Vitals / physical screen:** ${s.vitals_summary || "Not recorded"}`,
      `- **Medication history:** ${s.medication_history || "Not recorded"}`,
      `- **Substance history:** ${s.substance_history || "Not recorded"}`,
      "",
    );
  }

  if (input.problemRepresentation) {
    lines.push("## Problem representation", input.problemRepresentation, "");
  } else if (input.narrative) {
    lines.push("## Anonymised clinical narrative", input.narrative.slice(0, 1800), "");
  }

  lines.push("## Recorded finding states");
  lines.push(
    presentFindings.length
      ? presentFindings.map((f) => `- [Present] ${f.label}${f.evidence_excerpt ? ` — ${f.evidence_excerpt}` : ""}`).join("\n")
      : "- None recorded as present.",
  );
  if (absentFindings.length) {
    lines.push("", "### Explicitly assessed absent", absentFindings.map((f) => `- [Absent (assessed)] ${f.label}`).join("\n"));
  }
  if (unassessedFindings.length) {
    lines.push("", "### Not yet assessed / unknown (requires completion)", unassessedFindings.map((f) => `- [${f.state}] ${f.label}`).join("\n"));
  }
  if (contradictions.length) {
    lines.push("", "### Contradictory findings to reconcile", contradictions.map((f) => `- [Contradictory] ${f.label}`).join("\n"));
  }

  if (input.differentials.length) {
    lines.push(
      "",
      "## Working differential (non-definitive — clinician verification required)",
      ...input.differentials.map(
        (d) => `- **${d.diagnosis_name}** (${d.category} · ${d.urgency}${d.icd_code ? ` · candidate ICD-11 ${d.icd_code}` : ""})`,
      ),
    );
  }

  if (input.investigations.length) {
    lines.push(
      "",
      "## Investigations under consideration",
      ...input.investigations.map((inv) => `- ${inv.name} (${inv.urgency} · status: ${inv.status})`),
    );
  }

  if (input.plans.length) {
    lines.push(
      "",
      "## Management considerations & safety precautions (non-prescriptive)",
      ...input.plans.map((p) => `- **${p.title}** (${p.clinician_decision}): ${p.consideration_text}`),
    );
  }

  return lines.join("\n");
}
