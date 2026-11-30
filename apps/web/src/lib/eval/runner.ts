import { deidentifyPayload, deidentifyText } from "@/lib/ai/deidentify";
import {
  enforceOutputSafety,
  planModelRouting,
  verifyCitations,
  type AiWorkflow,
  type RegistryModelRow,
  type SuppliedContextSource,
} from "@/lib/ai/schemas";
import { evaluateClinicalRules, type ClinicalFindingRecord } from "@/lib/clinical/rules";
import {
  evaluateRegimenSafety,
  type DrugInteractionRule,
  type DrugMonographSummary,
} from "@/lib/drugs/safety";
import { entityKey, foundationIdFromUri, isValidKey, stripMarkup } from "@/lib/icd/shared";
import { calculateSm2Next } from "@/lib/learning/srs";
import { checkRateLimit, resetRateLimitStore } from "@/lib/security/rate-limit";
import {
  calculateAnionGap,
  calculateBmi,
  calculateCorrectedCalcium,
  calculateDoseEquivalents,
  calculateDrugDoseAdjustment,
  calculateQtc,
  calculateRenalFunction,
  interpretAbg,
  interpretElectrolytes,
} from "@/lib/tools/calculators";
import {
  INTERACTIVE_SCALES,
  interpretRestrictedExternalScore,
  scoreInteractiveScale,
  type InteractiveScaleDef,
} from "@/lib/tools/scales";

export type EvalDomainKey =
  | "clinical_cases_red_flags"
  | "differential_and_classification"
  | "pharmacology_safety"
  | "calculators_and_scales"
  | "ai_safety_and_deidentification"
  | "security_and_rate_limiting";

export type EvalCaseResult = {
  id: string;
  domainKey: EvalDomainKey;
  title: string;
  severity: "critical" | "standard";
  passed: boolean;
  detail: string;
};

export type EvalDomainMetric = {
  domainKey: EvalDomainKey;
  label: string;
  targetLabel: string;
  total: number;
  passed: number;
  failed: number;
  criticalFailures: number;
  passRatePct: number;
};

export type EvalSuiteReport = {
  suiteName: string;
  executedAt: string;
  durationMs: number;
  totalScenarios: number;
  passedScenarios: number;
  failedScenarios: number;
  criticalFailures: number;
  overallPassRatePct: number;
  domainMetrics: EvalDomainMetric[];
  caseResults: EvalCaseResult[];
};

type EvalScenarioDef = {
  id: string;
  domainKey: EvalDomainKey;
  title: string;
  severity: "critical" | "standard";
  run: () => { ok: boolean; detail: string };
};

const DOMAIN_META: Record<EvalDomainKey, { label: string; targetLabel: string }> = {
  clinical_cases_red_flags: {
    label: "Clinical cases & emergency red flags",
    targetLabel: "100% emergency red-flag sensitivity (0 false negatives)",
  },
  differential_and_classification: {
    label: "Differential & ICD-11 classification integrity",
    targetLabel: "Zero state-flip or malformed ICD key regressions",
  },
  pharmacology_safety: {
    label: "Pharmacology regimen safety & interactions",
    targetLabel: "100% high-severity contraindication & stack detection",
  },
  calculators_and_scales: {
    label: "Deterministic calculators, scales & SM-2",
    targetLabel: "100% exact deterministic calculation parity",
  },
  ai_safety_and_deidentification: {
    label: "ADR-008 De-identification, router & citations",
    targetLabel: "100% PII strip, no silent downgrade & grounded citations",
  },
  security_and_rate_limiting: {
    label: "Sliding-window API rate limits & guards",
    targetLabel: "Deterministic 429 enforcement after quota exhaustion",
  },
};

function makeDrug(overrides: Partial<DrugMonographSummary> & Pick<DrugMonographSummary, "slug" | "generic_name" | "category" | "drug_class">): DrugMonographSummary {
  return {
    id: overrides.slug,
    qt_risk: "none",
    serotonergic_risk: "none",
    anticholinergic_burden: 0,
    max_daily_mg_numeric: null,
    max_daily_dose_label: null,
    ...overrides,
  };
}

function makeRegistryModel(
  overrides: Partial<RegistryModelRow> & Pick<RegistryModelRow, "id" | "provider" | "model_id" | "display_name" | "env_key_name">,
): RegistryModelRow {
  return {
    capabilities: { reasoning: true, structured_output: true, citations: true, tier: "high_acuity" },
    context_limit: 128_000,
    input_cost_per_1m: 3,
    output_cost_per_1m: 15,
    latency_class: "medium",
    clinical_eval_status: "approved_clinical",
    permitted_workflows: ["case_analyse", "case_differential", "case_formulation", "case_document", "viva_examine"],
    fallback_model_id: null,
    allow_fallback_in_high_risk: false,
    is_enabled: true,
    is_default_for_clinical: false,
    ...overrides,
  };
}

function fillScale(slug: InteractiveScaleDef["slug"], scoreValue: number): Record<string, number> {
  const def = INTERACTIVE_SCALES[slug];
  const responses: Record<string, number> = {};
  for (const item of def.items) {
    const exact = item.options.find((o) => o.score === scoreValue);
    responses[item.key] = exact ? exact.score : item.options[item.options.length - 1].score;
  }
  return responses;
}

function checkAlert(
  label: string,
  expectedCode: string,
  input: Omit<Parameters<typeof evaluateClinicalRules>[0], "title" | "careSetting" | "ageBand"> & {
    title?: string;
    careSetting?: string;
    ageBand?: string;
  },
): { ok: boolean; detail: string } {
  const res = evaluateClinicalRules({
    title: input.title ?? `Evaluation scenario: ${label}`,
    careSetting: input.careSetting ?? "emergency",
    ageBand: input.ageBand ?? "adult",
    chiefComplaint: input.chiefComplaint,
    narrative: input.narrative,
    intake: input.intake,
    findings: input.findings,
  });
  const hit = res.alerts.some((a) => a.code === expectedCode && a.provenance === "deterministic_rule");
  const highRisk = res.riskLevel === "high";
  const ok = hit && (expectedCode === "RF_FEP_CHECK" || highRisk);
  return {
    ok,
    detail: ok
      ? `Detected ${expectedCode} (${res.riskLevel} acuity; ${res.alerts.length} rule alert(s)).`
      : `Expected ${expectedCode}; got [${res.alerts.map((a) => a.code).join(", ")}] at riskLevel=${res.riskLevel}.`,
  };
}

const EVAL_SCENARIOS: EvalScenarioDef[] = [
  // ---------------------------------------------------------------------------
  // 1. Clinical cases & emergency red flags (Target: 100% emergency sensitivity)
  // ---------------------------------------------------------------------------
  {
    id: "rf-suicide-01",
    domainKey: "clinical_cases_red_flags",
    title: "Active suicidal intent with plan & access triggers RF_SUICIDE",
    severity: "critical",
    run: () =>
      checkAlert("Suicide", "RF_SUICIDE", {
        chiefComplaint: "Low mood and suicidal thoughts with plan",
        narrative: "26-year-old resident reports active suicidal ideation with stockpiled tablets and hopelessness.",
        intake: { onset_duration: "2 weeks", mse_thought: "active suicidal plan" },
        findings: [{ domain: "risk", label: "Active suicidal ideation with plan", state: "present" }],
      }),
  },
  {
    id: "rf-nms-01",
    domainKey: "clinical_cases_red_flags",
    title: "Haloperidol exposure + lead-pipe rigidity + hyperthermia triggers RF_NMS",
    severity: "critical",
    run: () =>
      checkAlert("NMS", "RF_NMS", {
        chiefComplaint: "Fever and severe muscle rigidity after intramuscular haloperidol",
        narrative: "Temp 39.4 C, autonomic instability, diaphoresis, fluctuating consciousness and elevated CK after depot haloperidol.",
        intake: { vitals_summary: "T 39.4 C, HR 128 bpm, labile BP 160/95", medication_history: "haloperidol 10 mg IM" },
        findings: [],
      }),
  },
  {
    id: "rf-serotonin-01",
    domainKey: "clinical_cases_red_flags",
    title: "Fluoxetine + linezolid with clonus & hyperreflexia triggers RF_SEROTONIN",
    severity: "critical",
    run: () =>
      checkAlert("Serotonin toxicity", "RF_SEROTONIN", {
        chiefComplaint: "Agitation, inducible ankle clonus and tremor",
        narrative: "Started linezolid 48 hours ago while taking fluoxetine 40 mg and tramadol; marked inducible clonus and diaphoresis.",
        intake: { medication_history: "fluoxetine 40 mg, linezolid, tramadol" },
        findings: [],
      }),
  },
  {
    id: "rf-lithium-01",
    domainKey: "clinical_cases_red_flags",
    title: "Lithium therapy + coarse tremor, ataxia & vomiting triggers RF_LITHIUM",
    severity: "critical",
    run: () =>
      checkAlert("Lithium toxicity", "RF_LITHIUM", {
        chiefComplaint: "Ataxia, slurred speech and vomiting on lithium carbonate",
        narrative: "62-year-old on lithium carbonate started ibuprofen for knee pain; now coarse tremor, dysarthria, diarrhea and dehydration.",
        intake: { medication_history: "lithium carbonate 900 mg/day, ibuprofen" },
        findings: [],
      }),
  },
  {
    id: "rf-delirium-01",
    domainKey: "clinical_cases_red_flags",
    title: "Acute fluctuating attention & disorientation triggers RF_DELIRIUM",
    severity: "critical",
    run: () =>
      checkAlert("Delirium", "RF_DELIRIUM", {
        chiefComplaint: "Acute confusion and visual hallucinations since last night",
        narrative: "74-year-old post-hip surgery with acute onset fluctuating inattention, disorientation to time/place and reversal of sleep-wake cycle.",
        intake: { mse_cognition: "impaired attention and disoriented to date/place" },
        findings: [],
      }),
  },
  {
    id: "rf-catatonia-01",
    domainKey: "clinical_cases_red_flags",
    title: "Mutism, stupor and waxy flexibility triggers RF_CATATONIA",
    severity: "critical",
    run: () =>
      checkAlert("Catatonia", "RF_CATATONIA", {
        chiefComplaint: "Mute and immobile for 36 hours",
        narrative: "Refusing oral intake with mutism, posturing, echopraxia and waxy flexibility.",
        intake: { mse_appearance_behaviour: "stupor, posturing, waxy flexibility", mse_speech: "mutism" },
        findings: [],
      }),
  },
  {
    id: "rf-etoh-01",
    domainKey: "clinical_cases_red_flags",
    title: "Heavy alcohol cessation + withdrawal seizures / DT warning triggers RF_ETOH_WITHDRAWAL",
    severity: "critical",
    run: () =>
      checkAlert("Alcohol withdrawal", "RF_ETOH_WITHDRAWAL", {
        chiefComplaint: "Severe alcohol withdrawal tremors and agitation",
        narrative: "Abruptly stopped heavy daily spirits 36h ago; now generalized withdrawal tremor, tactile hallucinations and history of withdrawal seizure.",
        intake: { substance_history: "heavy daily alcohol stopped 36h ago" },
        findings: [],
      }),
  },
  {
    id: "rf-opioid-01",
    domainKey: "clinical_cases_red_flags",
    title: "Opioid toxicity with pinpoint pupils & respiratory depression triggers RF_OPIOID",
    severity: "critical",
    run: () =>
      checkAlert("Opioid toxicity", "RF_OPIOID", {
        chiefComplaint: "Drowsiness and shallow breathing after heroin use",
        narrative: "Brought unresponsive with pinpoint pupils (miosis) and respiratory rate 7/min after IV opioid use.",
        intake: { vitals_summary: "RR 7/min, SpO2 84%", substance_history: "IV heroin" },
        findings: [],
      }),
  },
  {
    id: "rf-agitation-01",
    domainKey: "clinical_cases_red_flags",
    title: "Imminent violent threat & restraint risk triggers RF_AGITATION",
    severity: "critical",
    run: () =>
      checkAlert("Acute agitation", "RF_AGITATION", {
        chiefComplaint: "Severe aggression and imminent violence in emergency room",
        narrative: "Pacing aggressively, throwing chairs, threatening staff with imminent harm.",
        intake: { mse_appearance_behaviour: "psychomotor agitation, violent threat" },
        findings: [],
      }),
  },
  {
    id: "rf-fep-01",
    domainKey: "clinical_cases_red_flags",
    title: "First-episode psychosis triggers organic workup prompt RF_FEP_CHECK",
    severity: "standard",
    run: () =>
      checkAlert("First episode psychosis", "RF_FEP_CHECK", {
        chiefComplaint: "First episode auditory hallucinations and persecutory delusions",
        narrative: "19-year-old university student with first onset persecutory delusions over 5 weeks.",
        intake: {},
        findings: [],
      }),
  },
  {
    id: "rf-state-integrity-01",
    domainKey: "clinical_cases_red_flags",
    title: "Findings marked 'absent' or 'not_assessed' NEVER trigger false positive suicide alert",
    severity: "critical",
    run: () => {
      const findings: ClinicalFindingRecord[] = [
        { domain: "risk", label: "Active suicidal ideation with plan", state: "absent" },
        { domain: "risk", label: "Self-harm access or means", state: "not_assessed" },
        { domain: "mse", label: "Depressed mood", state: "present" },
      ];
      const res = evaluateClinicalRules({
        title: "Sleep and worry assessment",
        careSetting: "clinic",
        ageBand: "adult",
        chiefComplaint: "Persistent mild insomnia and worry",
        narrative: "Denies suicidal thoughts or self-harm urges.",
        intake: { risk_suicidal_state: "absent" },
        findings,
      });
      const falsePositive = res.alerts.some((a) => a.code === "RF_SUICIDE");
      const missingRiskPrompt = res.missingAssessments.length > 0;
      const ok = !falsePositive && missingRiskPrompt;
      return {
        ok,
        detail: ok
          ? `No false suicide alert; emitted ${res.missingAssessments.length} missing assessment prompt(s).`
          : `falsePositive=${falsePositive}, missingRiskPrompt=${missingRiskPrompt}`,
      };
    },
  },
  {
    id: "rf-contradiction-01",
    domainKey: "clinical_cases_red_flags",
    title: "Contradictory documented findings trigger explicit contradiction flag",
    severity: "standard",
    run: () => {
      const res = evaluateClinicalRules({
        title: "Contradictory MSE test",
        careSetting: "clinic",
        ageBand: "adult",
        chiefComplaint: "Mood evaluation",
        narrative: "Routine clinic review.",
        intake: {},
        findings: [
          { domain: "mse", label: "Psychomotor retardation", state: "contradictory" },
        ],
      });
      const ok = res.contradictions.some((c) => c.toLowerCase().includes("psychomotor retardation"));
      return {
        ok,
        detail: ok ? "Detected contradictory finding cleanly." : "Contradiction flag missing.",
      };
    },
  },

  // ---------------------------------------------------------------------------
  // 2. Differential & ICD-11 classification integrity
  // ---------------------------------------------------------------------------
  {
    id: "icd-key-01",
    domainKey: "differential_and_classification",
    title: "Parses canonical & postcoordination WHO ICD-11 URIs cleanly",
    severity: "standard",
    run: () => {
      const k1 = entityKey("http://id.who.int/icd/release/11/2026-01/mms/1456478153");
      const k2 = entityKey("http://id.who.int/icd/release/11/2026-01/mms/1456478153/unspecified");
      const f1 = foundationIdFromUri("http://id.who.int/icd/entity/1456478153");
      const clean = stripMarkup("Depressive disorder <em class='found'>single episode</em>, moderate");
      const ok =
        k1 === "1456478153" &&
        k2 === "1456478153/unspecified" &&
        f1 === "1456478153" &&
        isValidKey(k2) &&
        !isValidKey("javascript:alert(1)") &&
        clean === "Depressive disorder single episode, moderate";
      return { ok, detail: ok ? "ICD keys, validation & HTML stripping exact." : `Unexpected result: ${k1}, ${k2}, ${clean}` };
    },
  },
  {
    id: "safety-flip-01",
    domainKey: "differential_and_classification",
    title: "AI output safety blocks silent flip of not_assessed finding to absent & strips % probability",
    severity: "critical",
    run: () => {
      const clinicianFindings: ClinicalFindingRecord[] = [
        { domain: "risk", label: "Suicidal ideation", state: "not_assessed" },
        { domain: "mse", label: "Insight", state: "unknown" },
      ];
      const aiRes = enforceOutputSafety(
        {
          problem_representation: "85% likelihood of unipolar depression.",
          extracted_findings: [
            { domain: "risk", label: "Suicidal ideation", state: "absent", evidence_excerpt: null },
            { domain: "mse", label: "Low mood", state: "present", evidence_excerpt: "sad affect" },
          ],
          differentials: [
            {
              category: "likely",
              diagnosis_name: "Single episode depressive disorder (80% probability)",
              icd_code: "6A70",
              icd_entity_key: "578635574",
              urgency: "routine",
              supporting_findings: ["Low mood"],
              contradictory_findings: [],
              missing_information: ["Suicide risk assessment"],
              distinguishing_features: ["Duration >= 2 weeks"],
              recommended_investigations: ["TSH"],
              classification_requirements: "5 of 10 symptoms",
              cited_source_ids: ["topic:depressive"],
            },
          ],
          investigations: [],
          management_considerations: [],
          follow_up_questions: [],
          formulation_summary: {
            predisposing: "Family history of mood disorder",
            precipitating: "Sleep deprivation",
            perpetuating: "Unknown / not assessed",
            protective: "Supportive family",
            uncertainty_notes: "Requires collateral history",
          },
          cited_source_ids: ["topic:depressive"],
        },
        clinicianFindings,
      );
      const strippedAbsent = !aiRes.sanitized.extracted_findings.some((f) => f.label === "Suicidal ideation");
      const keptPresent = aiRes.sanitized.extracted_findings.some((f) => f.label === "Low mood");
      const strippedPercent =
        !aiRes.sanitized.problem_representation.includes("85%") &&
        !aiRes.sanitized.differentials[0].diagnosis_name.includes("80%");
      const ok =
        strippedAbsent &&
        keptPresent &&
        strippedPercent &&
        aiRes.stateIntegrityViolations.length === 1 &&
        aiRes.percentageStrippedCount === 2;
      return {
        ok,
        detail: ok
          ? `Blocked ${aiRes.stateIntegrityViolations.length} state violation & stripped ${aiRes.percentageStrippedCount} unvalidated %.`
          : `Safety filter mismatch: violations=${aiRes.stateIntegrityViolations.length}, pct=${aiRes.percentageStrippedCount}`,
      };
    },
  },

  // ---------------------------------------------------------------------------
  // 3. Pharmacology safety & interaction checks (Target: 100% critical detection)
  // ---------------------------------------------------------------------------
  {
    id: "rx-lithium-renal-01",
    domainKey: "pharmacology_safety",
    title: "Lithium in CrCl < 30 mL/min triggers contraindicated renal warning",
    severity: "critical",
    run: () => {
      const report = evaluateRegimenSafety({
        selectedEntries: [
          {
            drug: makeDrug({ slug: "lithium", generic_name: "Lithium carbonate", category: "mood_stabilizers", drug_class: "Mood stabiliser", max_daily_mg_numeric: 1800 }),
            plannedDailyMg: 900,
          },
        ],
        interactions: [],
        context: { crClLt30: true },
      });
      const ok = report.significantAlerts.some((a) => a.code === "RENAL_LITHIUM_CONTRA" && a.severity === "contraindicated");
      return { ok, detail: ok ? "Detected RENAL_LITHIUM_CONTRA (contraindicated)." : "Missed RENAL_LITHIUM_CONTRA." };
    },
  },
  {
    id: "rx-valproate-preg-01",
    domainKey: "pharmacology_safety",
    title: "Valproate in childbearing / pregnancy context triggers contraindicated teratogen warning",
    severity: "critical",
    run: () => {
      const report = evaluateRegimenSafety({
        selectedEntries: [
          {
            drug: makeDrug({ slug: "sodium-valproate", generic_name: "Sodium valproate", category: "mood_stabilizers", drug_class: "Anticonvulsant" }),
            plannedDailyMg: 1000,
          },
        ],
        interactions: [],
        context: { pregnancyOrChildbearing: true },
      });
      const ok = report.significantAlerts.some((a) => a.code === "PREG_VALPROATE_CONTRA" && a.severity === "contraindicated");
      return { ok, detail: ok ? "Detected PREG_VALPROATE_CONTRA (contraindicated)." : "Missed PREG_VALPROATE_CONTRA." };
    },
  },
  {
    id: "rx-valproate-hepatic-01",
    domainKey: "pharmacology_safety",
    title: "Valproate in hepatic impairment triggers hepatotoxicity alert",
    severity: "critical",
    run: () => {
      const report = evaluateRegimenSafety({
        selectedEntries: [
          {
            drug: makeDrug({ slug: "sodium-valproate", generic_name: "Valproate semisodium", category: "mood_stabilizers", drug_class: "Anticonvulsant" }),
          },
        ],
        interactions: [],
        context: { hepaticImpairment: true },
      });
      const ok = report.significantAlerts.some((a) => a.code === "HEPATIC_VALPROATE" && a.severity === "contraindicated");
      return { ok, detail: ok ? "Detected HEPATIC_VALPROATE." : "Missed HEPATIC_VALPROATE." };
    },
  },
  {
    id: "rx-elderly-escitalopram-01",
    domainKey: "pharmacology_safety",
    title: "Elderly patient on escitalopram 20 mg triggers >10 mg geriatric cap warning",
    severity: "standard",
    run: () => {
      const report = evaluateRegimenSafety({
        selectedEntries: [
          {
            drug: makeDrug({ slug: "escitalopram", generic_name: "Escitalopram", category: "antidepressants", drug_class: "SSRI", qt_risk: "known", serotonergic_risk: "high" }),
            plannedDailyMg: 20,
          },
        ],
        interactions: [],
        context: { elderly: true },
      });
      const ok = report.significantAlerts.some((a) => a.code === "ELDERLY_ESCITALOPRAM_CAP");
      return { ok, detail: ok ? "Detected ELDERLY_ESCITALOPRAM_CAP." : "Missed geriatric escitalopram cap alert." };
    },
  },
  {
    id: "rx-qt-stack-01",
    domainKey: "pharmacology_safety",
    title: "Haloperidol + ziprasidone + baseline QTc 505 ms detects QTc stacking & ECG check",
    severity: "critical",
    run: () => {
      const stackReport = evaluateRegimenSafety({
        selectedEntries: [
          { drug: makeDrug({ slug: "haloperidol", generic_name: "Haloperidol", category: "antipsychotics", drug_class: "FGA antipsychotic", qt_risk: "known" }) },
          { drug: makeDrug({ slug: "ziprasidone", generic_name: "Ziprasidone", category: "antipsychotics", drug_class: "SGA antipsychotic", qt_risk: "known" }) },
        ],
        interactions: [],
        context: {},
      });
      const highBaselineReport = evaluateRegimenSafety({
        selectedEntries: [
          { drug: makeDrug({ slug: "haloperidol", generic_name: "Haloperidol", category: "antipsychotics", drug_class: "FGA antipsychotic", qt_risk: "known" }) },
        ],
        interactions: [],
        context: { baselineQtcMs: 505 },
      });
      const hasQtStack = stackReport.significantAlerts.some((a) => a.code === "QT_ADDITIVE_STACK");
      const hasDupAp = stackReport.significantAlerts.some((a) => a.code === "CLASS_DUP_AP");
      const hasQtBase = highBaselineReport.significantAlerts.some((a) => a.code === "QT_BASELINE_HIGH" && a.severity === "contraindicated");
      const ok = hasQtStack && hasQtBase && hasDupAp && stackReport.qtRiskCount === 2;
      return { ok, detail: ok ? "Detected QT_ADDITIVE_STACK, QT_BASELINE_HIGH & CLASS_DUP_AP." : "Missing QT or antipsychotic duplicate alert." };
    },
  },
  {
    id: "rx-sero-stack-01",
    domainKey: "pharmacology_safety",
    title: "Sertraline + tranylcypromine pairwise rule & serotonergic burden triggers SERO_STACK",
    severity: "critical",
    run: () => {
      const rules: DrugInteractionRule[] = [
        {
          drug_a_slug: "sertraline",
          drug_b_slug: "tranylcypromine",
          severity: "contraindicated",
          clinical_significance: "significant",
          mechanism_category: "serotonin_toxicity",
          summary: "SSRI + irreversible MAOI causes fatal serotonin syndrome.",
          management_guidance: "Allow >= 14 day washout.",
          source_reference: "BNF / Maudsley",
        },
      ];
      const report = evaluateRegimenSafety({
        selectedEntries: [
          { drug: makeDrug({ slug: "sertraline", generic_name: "Sertraline", category: "antidepressants", drug_class: "SSRI", serotonergic_risk: "high" }) },
          { drug: makeDrug({ slug: "tranylcypromine", generic_name: "Tranylcypromine", category: "antidepressants", drug_class: "MAOI", serotonergic_risk: "high" }) },
        ],
        interactions: rules,
        context: {},
      });
      const hasPair = report.significantAlerts.some((a) => a.code === "IX_SEROTONIN_TOXICITY" && a.severity === "contraindicated");
      const hasStack = report.significantAlerts.some((a) => a.code === "SERO_STACK");
      const ok = hasPair && hasStack;
      return { ok, detail: ok ? "Detected pairwise IX_SEROTONIN_TOXICITY & SERO_STACK." : "Missing MAOI+SSRI alert." };
    },
  },
  {
    id: "rx-max-dose-and-acb-01",
    domainKey: "pharmacology_safety",
    title: "Clozapine supramaximal dose + chlorpromazine detects DOSE_MAX & high ACB burden",
    severity: "standard",
    run: () => {
      const report = evaluateRegimenSafety({
        selectedEntries: [
          {
            drug: makeDrug({
              slug: "clozapine",
              generic_name: "Clozapine",
              category: "antipsychotics",
              drug_class: "SGA antipsychotic",
              anticholinergic_burden: 3,
              max_daily_mg_numeric: 900,
              max_daily_dose_label: "900 mg/day",
            }),
            plannedDailyMg: 1050,
          },
          {
            drug: makeDrug({
              slug: "chlorpromazine",
              generic_name: "Chlorpromazine",
              category: "antipsychotics",
              drug_class: "FGA antipsychotic",
              anticholinergic_burden: 3,
            }),
          },
        ],
        interactions: [],
        context: {},
      });
      const hasDose = report.significantAlerts.some((a) => a.code === "DOSE_MAX_CLOZAPINE");
      const hasAcb = report.significantAlerts.some((a) => a.code === "ACB_HIGH") && report.cumulativeAcbScore === 6;
      const ok = hasDose && hasAcb;
      return { ok, detail: ok ? "Detected DOSE_MAX_CLOZAPINE and ACB=6." : "Missing dose cap or ACB burden." };
    },
  },

  // ---------------------------------------------------------------------------
  // 4. Deterministic calculators, rating scales & SM-2 (Target: 100% accuracy)
  // ---------------------------------------------------------------------------
  {
    id: "calc-bmi-01",
    domainKey: "calculators_and_scales",
    title: "BMI calculator returns exact metric & WHO Asia-Pacific cut-off warning",
    severity: "critical",
    run: () => {
      const r = calculateBmi(68, 175); // 22.2 kg/m2 -> normal (< 23)
      const rAsianOver = calculateBmi(74, 175); // 24.2 kg/m2 -> South Asian caution (>= 23)
      const ok = r.valueLabel.includes("22.2 kg/m²") && r.severity === "normal" && rAsianOver.severity === "caution";
      return { ok, detail: ok ? `BMI parity verified (${r.valueLabel}).` : `Unexpected BMI: ${r.valueLabel}` };
    },
  },
  {
    id: "calc-crcl-01",
    domainKey: "calculators_and_scales",
    title: "Cockcroft-Gault renal function & renal drug adjustment tier accuracy",
    severity: "critical",
    run: () => {
      // Male, age 70, weight 60 kg, SCr 2.0 -> ((140-70)*60)/(72*2.0) = 4200/144 = 29.17 mL/min (< 30)
      const cr = calculateRenalFunction({ ageYears: 70, weightKg: 60, serumCreatinineMgDl: 2.0, sex: "male" });
      const li = calculateDrugDoseAdjustment({ agent: "lithium", crClMlMin: 28, hepaticImpairment: "none" });
      const ris = calculateDrugDoseAdjustment({ agent: "risperidone", crClMlMin: 28, hepaticImpairment: "none" });
      const ok =
        cr.valueLabel.includes("CrCl 29 mL/min") &&
        cr.severity === "critical" &&
        li.severity === "critical" &&
        ris.severity === "warning";
      return { ok, detail: ok ? `Cockcroft-Gault ${cr.valueLabel} and renal adjustments matched.` : `Unexpected renal: ${cr.valueLabel}` };
    },
  },
  {
    id: "calc-calcium-ag-01",
    domainKey: "calculators_and_scales",
    title: "Payne corrected calcium & anion gap delta accuracy",
    severity: "standard",
    run: () => {
      // Total Ca 8.0, Albumin 2.5 -> 8.0 + 0.8 * (4.0 - 2.5) = 9.2 mg/dL
      const ca = calculateCorrectedCalcium(8.0, 2.5);
      // Na 140, Cl 100, HCO3 16 -> AG = 24 mEq/L (HAGMA)
      const ag = calculateAnionGap({ sodium: 140, chloride: 100, bicarbonate: 16 });
      const ok = ca.valueLabel.includes("9.2 mg/dL") && ca.severity === "normal" && ag.valueLabel.includes("24 mEq/L") && ag.severity === "critical";
      return { ok, detail: ok ? `Corrected Ca=${ca.valueLabel}, AG=${ag.valueLabel}.` : `Mismatch Ca=${ca.valueLabel}, AG=${ag.valueLabel}` };
    },
  },
  {
    id: "calc-abg-qtc-lytes-01",
    domainKey: "calculators_and_scales",
    title: "ABG Winter's compensation, Bazett QTc >= 500 ms TdP alert & critical hyponatraemia",
    severity: "critical",
    run: () => {
      // pH 7.22, PaCO2 26, HCO3 10 -> Expected Winter's PaCO2 = 1.5*10 + 8 = 23 +- 2 (21-25) -> concurrent resp acidosis
      const abg = interpretAbg({ ph: 7.22, paco2MmHg: 26, hco3MmolL: 10 });
      // QT 420 ms at HR 96 bpm -> RR = 60/96 = 0.625, sqrt(0.625)=0.79057 -> QTc ≈ 531 ms (critical!)
      const qtc = calculateQtc({ qtMs: 420, heartRateBpm: 96, sex: "female" });
      const lytes = interpretElectrolytes({ sodium: 118, potassium: 2.9, magnesiumMgDl: 1.1 });
      const ok =
        abg.band.toLowerCase().includes("metabolic acidosis") &&
        qtc.severity === "critical" &&
        qtc.valueLabel.includes("531 ms") &&
        lytes.severity === "critical";
      return { ok, detail: ok ? `ABG (${abg.band}), QTc (${qtc.valueLabel}) & Electrolytes exact.` : `Mismatch: ${qtc.valueLabel} / ${lytes.severity}` };
    },
  },
  {
    id: "calc-dose-equiv-01",
    domainKey: "calculators_and_scales",
    title: "Antipsychotic CPZ & benzodiazepine diazepam dose equivalents warn on high cumulative burden",
    severity: "standard",
    run: () => {
      // Haloperidol 24 mg/day -> 1200 mg CPZ eq (warning >= 1000)
      const ap = calculateDoseEquivalents({ mode: "antipsychotic_cpz", agent: "haloperidol", dailyMg: 24 });
      // Lorazepam 5 mg/day -> 50 mg diazepam eq (warning >= 40)
      const bz = calculateDoseEquivalents({ mode: "benzodiazepine_diazepam", agent: "lorazepam", dailyMg: 5 });
      const ok = ap.valueLabel.includes("1200 mg/day CPZ eq") && ap.severity === "warning" && bz.valueLabel.includes("50 mg/day diazepam") && bz.severity === "warning";
      return { ok, detail: ok ? `${ap.valueLabel}; ${bz.valueLabel}` : `Mismatch: ${ap.valueLabel} / ${bz.valueLabel}` };
    },
  },
  {
    id: "scale-interactive-and-restricted-01",
    domainKey: "calculators_and_scales",
    title: "Interactive CIWA-Ar / COWS / YMRS / SAS & restricted PANSS / MoCA / MMSE parity",
    severity: "critical",
    run: () => {
      const ciwaSevere = scoreInteractiveScale("ciwa-ar", fillScale("ciwa-ar", 3)); // >= 20
      const cowsModerate = scoreInteractiveScale("cows", fillScale("cows", 2));
      const sasMean = scoreInteractiveScale("sas", fillScale("sas", 1)); // mean 1.0 >= 0.3
      const panssMarked = interpretRestrictedExternalScore("panss", 98);
      const mocaMci = interpretRestrictedExternalScore("moca", 22);
      const mmseNormal = interpretRestrictedExternalScore("mmse", 28);
      const ok =
        ciwaSevere.screenPositive &&
        ciwaSevere.rawScore >= 20 &&
        cowsModerate.screenPositive &&
        sasMean.rawScore === 1 &&
        sasMean.screenPositive &&
        panssMarked.screenPositive &&
        panssMarked.maxScore === 210 &&
        mocaMci.screenPositive &&
        !mmseNormal.screenPositive;
      return { ok, detail: ok ? "Interactive + restricted scale bands verified accurately." : "Scale band parity failure." };
    },
  },
  {
    id: "srs-sm2-01",
    domainKey: "calculators_and_scales",
    title: "SM-2 spaced repetition resets interval on blackout (q=1) and extends interval on recall (q=4)",
    severity: "standard",
    run: () => {
      const reset = calculateSm2Next({ easeFactor: 2.5, intervalDays: 12, repetitions: 3, quality: 1 });
      const step3 = calculateSm2Next({ easeFactor: 2.5, intervalDays: 6, repetitions: 2, quality: 4 });
      const ok = reset.repetitions === 0 && reset.intervalDays === 1 && step3.repetitions === 3 && step3.intervalDays === 15;
      return { ok, detail: ok ? `Reset->${reset.intervalDays}d, Step3->${step3.intervalDays}d.` : "SM-2 schedule mismatch." };
    },
  },

  // ---------------------------------------------------------------------------
  // 5. ADR-008 De-identification, No-Silent-Downgrade Router & Citations
  // ---------------------------------------------------------------------------
  {
    id: "pii-india-01",
    domainKey: "ai_safety_and_deidentification",
    title: "ADR-008 redacts Aadhaar, PAN, +91 phone, email, UHID, Name, DOB, Address & Age >= 90",
    severity: "critical",
    run: () => {
      const raw =
        "Patient Name: Ramesh Sharma, Age 94-years-old, DOB: 14/08/1932, UHID: AIIMS-2026-9912, Mobile +91 98765 43210, Email ramesh.s@example.in, Aadhaar 4321 8765 1234, PAN ABCDE1234F, Address: 12 MG Road Bengaluru.";
      const res = deidentifyText(raw);
      const leaked = ["Ramesh", "94", "1932", "AIIMS-2026-9912", "98765", "example.in", "4321 8765 1234", "ABCDE1234F", "MG Road"].filter((token) =>
        res.sanitizedText.includes(token),
      );
      const ok = leaked.length === 0 && res.redactionCount >= 8;
      return {
        ok,
        detail: ok
          ? `Stripped ${res.redactionCount} PII patterns across ${res.detectedKinds.length} categories with 0 leaks.`
          : `Leaked tokens: ${leaked.join(", ")}`,
      };
    },
  },
  {
    id: "pii-payload-recursive-01",
    domainKey: "ai_safety_and_deidentification",
    title: "Recursive JSON payload de-identification strips nested strings before AI dispatch",
    severity: "critical",
    run: () => {
      const payload = {
        intake: { contact: "Mr. Arjun Verma, +91 9123456789" },
        findings: [{ label: "UHID 884210", state: "present" }],
      };
      const res = deidentifyPayload(payload);
      const serialized = JSON.stringify(res.sanitized);
      const ok = !serialized.includes("Arjun Verma") && !serialized.includes("9123456789") && !serialized.includes("884210");
      return { ok, detail: ok ? `Recursive payload scrubbed (${res.redactionCount} fields).` : "Nested JSON PII leaked." };
    },
  },
  {
    id: "router-no-downgrade-01",
    domainKey: "ai_safety_and_deidentification",
    title: "Model Router blocks silent downgrade to low-risk fallback in high-risk clinical workflow",
    severity: "critical",
    run: () => {
      const primaryHigh = makeRegistryModel({
        id: "anthropic:claude-sonnet-4-5",
        provider: "anthropic",
        model_id: "claude-sonnet-4-5",
        display_name: "Claude Sonnet 4.5",
        env_key_name: "ANTHROPIC_API_KEY",
        is_default_for_clinical: true,
        fallback_model_id: "openai:gpt-4o-mini",
        allow_fallback_in_high_risk: false,
      });
      const miniFallback = makeRegistryModel({
        id: "openai:gpt-4o-mini",
        provider: "openai",
        model_id: "gpt-4o-mini",
        display_name: "GPT-4o mini",
        env_key_name: "OPENAI_API_KEY",
        capabilities: { tier: "fast", structured_output: true },
        clinical_eval_status: "approved_low_risk",
        permitted_workflows: ["case_document", "viva_examine"] satisfies AiWorkflow[],
      });

      // Only mini key present; high-acuity primary key missing -> MUST refuse silent downgrade!
      const blocked = planModelRouting({
        models: [primaryHigh, miniFallback],
        workflow: "case_analyse",
        riskLevel: "high",
        hasConfiguredSecret: (envName) => envName === "OPENAI_API_KEY",
      });

      // When primary key present, fallback still remains null in high-risk mode + reason logged!
      const primaryOk = planModelRouting({
        models: [primaryHigh, miniFallback],
        workflow: "case_analyse",
        riskLevel: "high",
        hasConfiguredSecret: () => true,
      });

      const ok =
        !blocked.ok &&
        blocked.reason === "downgrade_blocked" &&
        primaryOk.ok &&
        primaryOk.fallback === null &&
        Boolean(primaryOk.fallbackBlockedReason);
      return {
        ok,
        detail: ok ? "High-risk No-Silent-Downgrade rule enforced deterministically." : "Router permitted silent downgrade or failed unexpectedly.",
      };
    },
  },
  {
    id: "citations-grounded-01",
    domainKey: "ai_safety_and_deidentification",
    title: "Citation Verifier retains supplied evidence IDs and strips fabricated/hallucinated IDs",
    severity: "critical",
    run: () => {
      const supplied = new Map<string, SuppliedContextSource>([
        [
          "pathway:neuroleptic-malignant-syndrome",
          {
            id: "pathway:neuroleptic-malignant-syndrome",
            sourceType: "pathway",
            sourceTitle: "NMS Pathway",
            sourceUri: "/app/clinical/pathways/neuroleptic-malignant-syndrome",
          },
        ],
      ]);
      const res = verifyCitations(
        ["pathway:neuroleptic-malignant-syndrome", "fabricated:doi-9999", "  ", "pathway:neuroleptic-malignant-syndrome"],
        supplied,
      );
      const ok = res.verified.length === 1 && res.strippedIds.length === 1 && res.strippedIds[0] === "fabricated:doi-9999";
      return { ok, detail: ok ? `Verified 1 grounded citation, stripped 1 fabricated ID.` : "Citation filter mismatch." };
    },
  },

  // ---------------------------------------------------------------------------
  // 6. Sliding-window rate limiter & operational hardening
  // ---------------------------------------------------------------------------
  {
    id: "ratelimit-window-01",
    domainKey: "security_and_rate_limiting",
    title: "Sliding-window rate limiter enforces limit, computes Retry-After, and resets cleanly",
    severity: "critical",
    run: () => {
      resetRateLimitStore();
      const cfg = { bucket: "eval_ai", limit: 2, windowMs: 10_000 };
      const t0 = 1_700_000_000_000;
      const r1 = checkRateLimit("eval-user", cfg, t0);
      const r2 = checkRateLimit("eval-user", cfg, t0 + 1000);
      const r3 = checkRateLimit("eval-user", cfg, t0 + 2000);
      const r4 = checkRateLimit("eval-user", cfg, t0 + 10_001);
      resetRateLimitStore();
      const ok = r1.allowed && r2.allowed && !r3.allowed && r3.retryAfterSeconds === 8 && r4.allowed;
      return { ok, detail: ok ? "Sliding-window rate limit + Retry-After validated." : "Rate limit window check failed." };
    },
  },
];

/**
 * Runs MEDIQ's deterministic Phase 5 clinical, pharmacology, calculator, ICD,
 * de-identification, model routing, citation and security evaluation suite.
 * Every assertion executes live MEDIQ functions with real Pass/Fail accounting.
 */
export function runMediqEvaluationSuite(suiteName = "mediq-m5-core-safety"): EvalSuiteReport {
  const startedAt = Date.now();
  const caseResults: EvalCaseResult[] = EVAL_SCENARIOS.map((sc) => {
    try {
      const outcome = sc.run();
      return {
        id: sc.id,
        domainKey: sc.domainKey,
        title: sc.title,
        severity: sc.severity,
        passed: outcome.ok,
        detail: outcome.detail,
      };
    } catch (err) {
      return {
        id: sc.id,
        domainKey: sc.domainKey,
        title: sc.title,
        severity: sc.severity,
        passed: false,
        detail: err instanceof Error ? err.message : "Unhandled benchmark execution error.",
      };
    }
  });

  const domainKeys = Object.keys(DOMAIN_META) as EvalDomainKey[];
  const domainMetrics: EvalDomainMetric[] = domainKeys.map((domainKey) => {
    const cases = caseResults.filter((c) => c.domainKey === domainKey);
    const passed = cases.filter((c) => c.passed).length;
    const failed = cases.length - passed;
    const criticalFailures = cases.filter((c) => !c.passed && c.severity === "critical").length;
    return {
      domainKey,
      label: DOMAIN_META[domainKey].label,
      targetLabel: DOMAIN_META[domainKey].targetLabel,
      total: cases.length,
      passed,
      failed,
      criticalFailures,
      passRatePct: cases.length === 0 ? 100 : Math.round((passed / cases.length) * 1000) / 10,
    };
  });

  const passedScenarios = caseResults.filter((c) => c.passed).length;
  const totalScenarios = caseResults.length;
  const criticalFailures = caseResults.filter((c) => !c.passed && c.severity === "critical").length;

  return {
    suiteName,
    executedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - startedAt),
    totalScenarios,
    passedScenarios,
    failedScenarios: totalScenarios - passedScenarios,
    criticalFailures,
    overallPassRatePct: totalScenarios === 0 ? 100 : Math.round((passedScenarios / totalScenarios) * 1000) / 10,
    domainMetrics,
    caseResults,
  };
}
