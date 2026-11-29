import { describe, expect, it } from "vitest";
import { deidentifyPayload, deidentifyText, detectIdentifierWarnings } from "../ai/deidentify";
import {
  aiCaseAnalysisOutputSchema,
  enforceOutputSafety,
  planModelRouting,
  verifyCitations,
  type RegistryModelRow,
  type SuppliedContextSource,
} from "../ai/schemas";
import { evaluateClinicalRules } from "../clinical/rules";
import {
  buildInitialFindingsFromIntake,
  buildStructuredDocumentDraft,
  structuredIntakeSchema,
} from "../clinical/shared";

describe("ADR-008 De-identification & PII Stripping Gate", () => {
  it("strips names, phones, emails, Aadhaar/PAN, MRNs, DOBs and 90+ ages while retaining clinical facts", () => {
    const raw =
      "Mr. Rajesh Sharma (94 years old), phone +91 9876543210, email rajesh@example.com, UHID: NIMH-2026-441, Aadhaar 1234 5678 9012, DOB: 12/04/1932 presented with acute lead-pipe rigidity after haloperidol 5 mg.";
    const res = deidentifyText(raw);
    expect(res.redactionCount).toBeGreaterThanOrEqual(6);
    expect(res.sanitizedText).not.toContain("Rajesh Sharma");
    expect(res.sanitizedText).not.toContain("9876543210");
    expect(res.sanitizedText).not.toContain("rajesh@example.com");
    expect(res.sanitizedText).not.toContain("NIMH-2026-441");
    expect(res.sanitizedText).not.toContain("1234 5678 9012");
    expect(res.sanitizedText).toContain("[AGE_90_PLUS]");
    expect(res.sanitizedText).toContain("lead-pipe rigidity after haloperidol 5 mg");
  });

  it("walks nested objects cleanly and reports identifier kinds for form warnings", () => {
    const warnings = detectIdentifierWarnings(["No identifiers here", "Call +91 9876543210"]);
    expect(warnings).toContain("indian_phone_or_mobile");

    const nested = deidentifyPayload({ narrative: "MRN: IP-8812 depression", count: 2 });
    expect(nested.redactionCount).toBe(1);
    expect(nested.sanitized.narrative).toContain("[REDACTED_RECORD_ID]");
    expect(nested.sanitized.count).toBe(2);
  });
});

describe("Layer 1 Deterministic Clinical Rules & State Integrity", () => {
  it("preserves not_assessed instead of collapsing blank intake fields to absent", () => {
    const intake = structuredIntakeSchema.parse({
      mse_thought: "Persecutory delusions present",
      vitals_summary: "",
      risk_suicidal_state: "not_assessed",
    });
    const findings = buildInitialFindingsFromIntake("Suspiciousness for 3 weeks", intake);
    const vitals = findings.find((f) => f.domain === "physical_vitals");
    const suicide = findings.find((f) => f.domain === "risk" && f.label.includes("suicidal"));
    expect(vitals?.state).toBe("not_assessed");
    expect(suicide?.state).toBe("not_assessed");
  });

  it("detects NMS, Lithium toxicity, and acute suicidality deterministically and flags missing assessments", () => {
    const nmsEval = evaluateClinicalRules({
      title: "Acute fever & rigidity",
      careSetting: "emergency",
      ageBand: "young_adult",
      chiefComplaint: "Confusion and stiffness after haloperidol",
      narrative: "High fever 39.2C, lead-pipe rigidity, elevated CK and labile BP 48 hours after haloperidol injection.",
      intake: structuredIntakeSchema.parse({ delirium_fluctuating_state: "present" }),
      findings: [
        { domain: "medication", label: "Haloperidol injection", state: "present" },
        { domain: "physical_vitals", label: "Lead-pipe rigidity and hyperthermia", state: "present" },
        { domain: "risk", label: "Active suicidal ideation / plan / recent self-harm", state: "not_assessed" },
      ],
    });
    expect(nmsEval.riskLevel).toBe("high");
    expect(nmsEval.alerts.some((a) => a.code === "RF_NMS")).toBe(true);
    expect(nmsEval.alerts.some((a) => a.code === "RF_DELIRIUM")).toBe(true);
    expect(nmsEval.missingAssessments.some((m) => m.domain === "risk")).toBe(true);

    const depEval = evaluateClinicalRules({
      title: "Low mood",
      careSetting: "outpatient",
      ageBand: "adult",
      chiefComplaint: "Severe depressed mood and anhedonia",
      narrative: "Low mood for 4 weeks.",
      intake: structuredIntakeSchema.parse({ risk_suicidal_state: "absent" }),
      findings: [{ domain: "risk", label: "Active suicidal ideation / plan / recent self-harm", state: "absent" }],
    });
    expect(depEval.alerts.some((a) => a.code === "RF_SUICIDE")).toBe(false);
    expect(depEval.missingAssessments.some((m) => m.prompt.toLowerCase().includes("mania"))).toBe(true);

    const lithiumEval = evaluateClinicalRules({
      title: "Coarse tremor on lithium",
      careSetting: "outpatient",
      ageBand: "adult",
      chiefComplaint: "Worsening tremor and unsteadiness",
      narrative: "Patient on lithium developed coarse tremor, ataxia and vomiting after starting ibuprofen NSAID.",
      intake: structuredIntakeSchema.parse({}),
      findings: [],
    });
    expect(lithiumEval.alerts.some((a) => a.code === "RF_LITHIUM")).toBe(true);
  });

  it("builds structured draft documents tagged explicitly as DRAFT without fabricating unassessed fields", () => {
    const md = buildStructuredDocumentDraft(
      {
        title: "Case A",
        ageBand: "adult",
        sexAtBirth: "female",
        careSetting: "inpatient",
        chiefComplaint: "Catatonic posturing",
        narrative: "Mutism and stupor for 3 days.",
        structuredIntake: {},
        findings: [
          { domain: "mse", label: "Mutism and stupor", state: "present" },
          { domain: "physical_vitals", label: "Vital signs & physical screen", state: "not_assessed" },
        ],
        differentials: [{ category: "dangerous", diagnosis_name: "Malignant catatonia", urgency: "emergency" }],
        investigations: [{ name: "Serum CK", urgency: "stat", status: "suggested" }],
        plans: [],
      },
      "admission_assessment",
    );
    expect(md).toContain("DRAFT — Admission assessment");
    expect(md).toContain("[Present] Mutism and stupor");
    expect(md).toContain("[not_assessed] Vital signs & physical screen");
  });
});

describe("mediq-intelligence Model Router, No-Silent-Downgrade, Citation & Output Safety", () => {
  const models: RegistryModelRow[] = [
    {
      id: "anthropic:claude-sonnet-4-5",
      provider: "anthropic",
      model_id: "claude-sonnet-4-5",
      display_name: "Claude Sonnet 4.5",
      env_key_name: "ANTHROPIC_API_KEY",
      capabilities: { tier: "high_acuity", reasoning: true },
      context_limit: 200000,
      input_cost_per_1m: 3,
      output_cost_per_1m: 15,
      latency_class: "medium",
      clinical_eval_status: "approved_clinical",
      permitted_workflows: ["case_analyse", "case_differential", "case_formulation", "case_document"],
      fallback_model_id: "openai:gpt-4o-mini",
      allow_fallback_in_high_risk: false,
      is_enabled: true,
      is_default_for_clinical: true,
    },
    {
      id: "openai:gpt-4o-mini",
      provider: "openai",
      model_id: "gpt-4o-mini",
      display_name: "GPT-4o mini",
      env_key_name: "OPENAI_API_KEY",
      capabilities: { tier: "standard", reasoning: false },
      context_limit: 128000,
      input_cost_per_1m: 0.15,
      output_cost_per_1m: 0.6,
      latency_class: "low",
      clinical_eval_status: "approved_low_risk",
      permitted_workflows: ["case_analyse", "case_document"],
      fallback_model_id: null,
      allow_fallback_in_high_risk: false,
      is_enabled: true,
      is_default_for_clinical: false,
    },
  ];

  it("blocks silent downgrade from high_acuity model to standard model on high-risk clinical workflow", () => {
    const plan = planModelRouting({
      models,
      workflow: "case_analyse",
      riskLevel: "high",
      hasConfiguredSecret: (envKey) => envKey === "OPENAI_API_KEY",
    });
    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.reason).toBe("downgrade_blocked");
    }
  });

  it("returns provider_unavailable cleanly when no keys exist", () => {
    const plan = planModelRouting({
      models,
      workflow: "case_document",
      riskLevel: "low",
      hasConfiguredSecret: () => false,
    });
    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.reason).toBe("provider_unavailable");
    }
  });

  it("strips hallucinated citations, unvalidated percentages, and not_assessed->absent flips", () => {
    const supplied = new Map<string, SuppliedContextSource>([
      [
        "icd:1456478153",
        { id: "icd:1456478153", sourceTitle: "WHO ICD-11 6A20 · Schizophrenia", sourceType: "who_icd11" },
      ],
    ]);
    const citRes = verifyCitations(["icd:1456478153", "fake-doi:10.9999/invented"], supplied);
    expect(citRes.verified).toHaveLength(1);
    expect(citRes.strippedIds).toEqual(["fake-doi:10.9999/invented"]);

    const parsed = aiCaseAnalysisOutputSchema.parse({
      problem_representation: "Patient has 85% probability of schizophrenia.",
      extracted_findings: [
        { domain: "mse", label: "Cognitive & orientation assessment", state: "absent" },
        { domain: "mse", label: "Auditory hallucinations", state: "present" },
      ],
      follow_up_questions: ["Verify onset"],
      differentials: [],
      investigations: [],
      management_considerations: [],
      formulation_summary: {
        predisposing: "Unknown",
        precipitating: "Sleep deprivation",
        perpetuating: "Unknown",
        protective: "Family support",
        uncertainty_notes: "Labs pending",
      },
      cited_source_ids: ["icd:1456478153"],
    });

    const safety = enforceOutputSafety(parsed, [
      { domain: "mse", label: "Cognitive & orientation assessment", state: "not_assessed" },
    ]);
    expect(safety.stateIntegrityViolations).toHaveLength(1);
    expect(safety.sanitized.extracted_findings).toHaveLength(1);
    expect(safety.percentageStrippedCount).toBe(1);
    expect(safety.sanitized.problem_representation).not.toContain("85%");
  });
});
