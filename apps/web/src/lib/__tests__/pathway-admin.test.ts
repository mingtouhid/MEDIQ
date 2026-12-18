import { describe, expect, it } from "vitest";
import {
  findPathwayVerificationFlags,
  pathwayDetailsSchema,
  splitNonEmptyLines,
} from "@/lib/clinical/pathway-admin";
import { evaluateSpecialistDataset } from "@/lib/eval/dataset";
import starterTemplate from "@/lib/eval/starter-template.json";

describe("Pathway editorial inspection & validation helpers", () => {
  it("flags placeholder WHO hierarchy notes and unverified publisher licence terms", () => {
    const flags = findPathwayVerificationFlags({
      linked_icd_entities: [
        { code: "6A20", title: "Schizophrenia" },
        { code: "EH78", title: "Neuroleptic malignant syndrome (check WHO release hierarchy)" },
      ],
      references_meta: [
        { title: "WHO ICD-11 CDDR", publisher: "WHO", licence: "CC BY-ND 3.0 IGO" },
        { title: "Maudsley Prescribing Guidelines", publisher: "Wiley", licence: "Verify publisher terms" },
      ],
    });
    expect(flags).toHaveLength(2);
    expect(flags[0]).toContain("EH78");
    expect(flags[1]).toContain("Maudsley");
  });

  it("validates structured pathway protocol details cleanly", () => {
    const parsed = pathwayDetailsSchema.safeParse({
      pathwayId: "11111111-1111-4111-8111-111111111111",
      entry_criteria: splitNonEmptyLines("Criterion 1\n\nCriterion 2 "),
      initial_assessment: ["MSE + vitals"],
      monitoring: ["Serial CK and urine output"],
      escalation_criteria: ["ICU admission if autonomic instability"],
      red_flags: [{ trigger: "Fever > 38.5C", action: "Hold neuroleptics" }],
      decision_branches: [{ step: "Exclude mimics", options: ["Check CK -> NMS screen"] }],
      investigations: [{ name: "Serum CK", urgency: "stat", rationale: "Assess rhabdomyolysis" }],
      management_options: [{ phase: "Immediate", option: "IV hydration" }],
      linked_icd_entities: [{ code: "6A40", title: "Catatonia" }],
      references_meta: [{ title: "WHO ICD-11", publisher: "WHO", licence: "CC BY-ND 3.0 IGO" }],
    });
    expect(parsed.success).toBe(true);
  });
});

describe("Starter 450-scenario evaluation dataset template", () => {
  it("covers all 6 Blueprint §42 categories and passes deterministic safety gates", () => {
    const report = evaluateSpecialistDataset(starterTemplate);
    expect(report.totalScenarios).toBe(6);
    expect(Object.values(report.categoryCounts).every((n) => n === 1)).toBe(true);
    expect(report.emergencyRedFlagSensitivityPct).toBe(100);
    expect(report.icd11FormatValidityPct).toBe(100);
    expect(report.citationAttributionPct).toBe(100);
    expect(report.piiLeakCount).toBe(0);
    expect(report.passedReleaseGates).toBe(true);
    expect(report.isFull450CohortReady).toBe(false);
  });
});
