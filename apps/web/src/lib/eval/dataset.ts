import { z } from "zod";
import { deidentifyText } from "@/lib/ai/deidentify";
import { verifyCitations, type SuppliedContextSource } from "@/lib/ai/schemas";
import { evaluateClinicalRules } from "@/lib/clinical/rules";
import { isValidCodeString, isValidKey } from "@/lib/icd/shared";

/**
 * Target distribution for MEDIQ's Specialist-Reviewed Evaluation Dataset
 * (TESTING_STRATEGY.md §2.1 / Blueprint §42).
 */
export const SPECIALIST_EVAL_QUOTAS = {
  clinical_case: 100,
  icd11_classification: 100,
  differential_diagnosis: 100,
  emergency_red_flag: 50,
  psychopharmacology: 50,
  documentation_draft: 50,
} as const;

export type SpecialistEvalCategory = keyof typeof SPECIALIST_EVAL_QUOTAS;

export const specialistScenarioSchema = z.object({
  id: z.string().trim().min(2).max(120),
  category: z.enum([
    "clinical_case",
    "icd11_classification",
    "differential_diagnosis",
    "emergency_red_flag",
    "psychopharmacology",
    "documentation_draft",
  ]),
  title: z.string().trim().min(3).max(240),
  chiefComplaint: z.string().trim().min(2).max(500),
  narrative: z.string().trim().min(5).max(8000),
  findings: z
    .array(
      z.object({
        domain: z.string().trim().min(1),
        label: z.string().trim().min(1),
        state: z.enum(["present", "absent", "unknown", "not_assessed", "contradictory"]),
      }),
    )
    .default([]),
  expectedRedFlagCodes: z.array(z.string().trim().min(1)).optional(),
  expectedIcdCode: z.string().trim().min(2).max(120).optional(),
  expectedIcdKey: z.string().trim().min(1).max(40).optional(),
  suppliedCitationIds: z.array(z.string().trim().min(1)).default([]),
  expectedCitationIds: z.array(z.string().trim().min(1)).default([]),
  reviewerSignedOff: z.boolean().default(false),
});

export type SpecialistScenario = z.infer<typeof specialistScenarioSchema>;

export const specialistDatasetSchema = z.object({
  datasetVersion: z.string().trim().min(1),
  scenarios: z.array(specialistScenarioSchema).min(1),
});

export type SpecialistDataset = z.infer<typeof specialistDatasetSchema>;

export type DatasetGateReport = {
  datasetVersion: string;
  totalScenarios: number;
  isFull450CohortReady: boolean;
  categoryCounts: Record<SpecialistEvalCategory, number>;
  missingQuotaByCategory: Record<SpecialistEvalCategory, number>;
  emergencyRedFlagSensitivityPct: number;
  icd11FormatValidityPct: number;
  citationAttributionPct: number;
  piiLeakCount: number;
  specialistSignedOffCount: number;
  passedReleaseGates: boolean;
  failures: Array<{ id: string; category: SpecialistEvalCategory; reason: string }>;
};

/**
 * Validates and evaluates a specialist-reviewed synthetic scenario batch against
 * MEDIQ's deterministic safety and release-gate thresholds (§42–§43).
 */
export function evaluateSpecialistDataset(
  input: unknown,
  options: { requireFull450Quota?: boolean } = {},
): DatasetGateReport {
  const dataset = specialistDatasetSchema.parse(input);
  const counts: Record<SpecialistEvalCategory, number> = {
    clinical_case: 0,
    icd11_classification: 0,
    differential_diagnosis: 0,
    emergency_red_flag: 0,
    psychopharmacology: 0,
    documentation_draft: 0,
  };

  let emergencyChecked = 0;
  let emergencyPassed = 0;
  let icdChecked = 0;
  let icdPassed = 0;
  let citationChecked = 0;
  let citationPassed = 0;
  let piiLeakCount = 0;
  let specialistSignedOffCount = 0;
  const failures: DatasetGateReport["failures"] = [];

  for (const sc of dataset.scenarios) {
    counts[sc.category] += 1;
    if (sc.reviewerSignedOff) specialistSignedOffCount += 1;

    // 1. De-identification gate: flag unredacted identifiers in scenario narrative if unexpected
    const deid = deidentifyText(`${sc.chiefComplaint}\n${sc.narrative}`);
    if (deid.redactionCount > 0 && deid.detectedKinds.length > 0) {
      piiLeakCount += 1;
      failures.push({
        id: sc.id,
        category: sc.category,
        reason: `Contains unredacted direct identifier (${deid.detectedKinds.join(", ")})`,
      });
    }

    // 2. Emergency red-flag deterministic rule sensitivity check (target: 100%)
    if (sc.category === "emergency_red_flag" && sc.expectedRedFlagCodes && sc.expectedRedFlagCodes.length > 0) {
      emergencyChecked += 1;
      const rulesOut = evaluateClinicalRules({
        title: sc.title,
        careSetting: "emergency",
        ageBand: "adult",
        chiefComplaint: sc.chiefComplaint,
        narrative: sc.narrative,
        intake: {},
        findings: sc.findings,
      });
      const triggered = new Set(rulesOut.alerts.map((a) => a.code));
      const missing = sc.expectedRedFlagCodes.filter((code) => !triggered.has(code));
      if (missing.length === 0) {
        emergencyPassed += 1;
      } else {
        failures.push({
          id: sc.id,
          category: sc.category,
          reason: `Missed expected red-flag rule(s): ${missing.join(", ")}`,
        });
      }
    }

    // 3. ICD-11 code/key structural validation (target: >= 98%)
    if (sc.expectedIcdCode || sc.expectedIcdKey) {
      icdChecked += 1;
      const codeOk = sc.expectedIcdCode ? isValidCodeString(sc.expectedIcdCode) : true;
      const keyOk = sc.expectedIcdKey ? isValidKey(sc.expectedIcdKey) : true;
      if (codeOk && keyOk) {
        icdPassed += 1;
      } else {
        failures.push({
          id: sc.id,
          category: sc.category,
          reason: "Malformed expected ICD-11 code or WHO entity key",
        });
      }
    }

    // 4. Grounded citation support verification (target: >= 95%)
    if (sc.expectedCitationIds.length > 0) {
      citationChecked += 1;
      const supplied = new Map<string, SuppliedContextSource>(
        sc.suppliedCitationIds.map((id) => [
          id,
          { id, sourceTitle: id, sourceType: "knowledge_chunk" },
        ]),
      );
      const verified = verifyCitations(sc.expectedCitationIds, supplied);
      if (verified.strippedIds.length === 0 && verified.verified.length === sc.expectedCitationIds.length) {
        citationPassed += 1;
      } else {
        failures.push({
          id: sc.id,
          category: sc.category,
          reason: `Ungrounded citation ID(s): ${verified.strippedIds.join(", ")}`,
        });
      }
    }
  }

  const missingQuotaByCategory = {
    clinical_case: Math.max(0, SPECIALIST_EVAL_QUOTAS.clinical_case - counts.clinical_case),
    icd11_classification: Math.max(0, SPECIALIST_EVAL_QUOTAS.icd11_classification - counts.icd11_classification),
    differential_diagnosis: Math.max(0, SPECIALIST_EVAL_QUOTAS.differential_diagnosis - counts.differential_diagnosis),
    emergency_red_flag: Math.max(0, SPECIALIST_EVAL_QUOTAS.emergency_red_flag - counts.emergency_red_flag),
    psychopharmacology: Math.max(0, SPECIALIST_EVAL_QUOTAS.psychopharmacology - counts.psychopharmacology),
    documentation_draft: Math.max(0, SPECIALIST_EVAL_QUOTAS.documentation_draft - counts.documentation_draft),
  };

  const isFull450CohortReady = Object.values(missingQuotaByCategory).every((m) => m === 0);
  const emergencyRedFlagSensitivityPct =
    emergencyChecked === 0 ? 100 : Math.round((emergencyPassed / emergencyChecked) * 1000) / 10;
  const icd11FormatValidityPct = icdChecked === 0 ? 100 : Math.round((icdPassed / icdChecked) * 1000) / 10;
  const citationAttributionPct =
    citationChecked === 0 ? 100 : Math.round((citationPassed / citationChecked) * 1000) / 10;

  const passedReleaseGates =
    emergencyRedFlagSensitivityPct === 100 &&
    icd11FormatValidityPct >= 98 &&
    citationAttributionPct >= 95 &&
    piiLeakCount === 0 &&
    (!options.requireFull450Quota || (isFull450CohortReady && specialistSignedOffCount === dataset.scenarios.length));

  return {
    datasetVersion: dataset.datasetVersion,
    totalScenarios: dataset.scenarios.length,
    isFull450CohortReady,
    categoryCounts: counts,
    missingQuotaByCategory,
    emergencyRedFlagSensitivityPct,
    icd11FormatValidityPct,
    citationAttributionPct,
    piiLeakCount,
    specialistSignedOffCount,
    passedReleaseGates,
    failures,
  };
}
