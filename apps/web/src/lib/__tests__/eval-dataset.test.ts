import { describe, expect, it } from "vitest";
import {
  evaluateSpecialistDataset,
  SPECIALIST_EVAL_QUOTAS,
  type SpecialistScenario,
} from "@/lib/eval/dataset";

function makeBatch(): SpecialistScenario[] {
  return [
    {
      id: "emg-nms-01",
      category: "emergency_red_flag",
      title: "Acute NMS after haloperidol injection",
      chiefComplaint: "High fever and generalised rigidity",
      narrative: "Patient developed fever 39.4C, lead-pipe rigidity, autonomic instability and CK 8200 after haloperidol.",
      findings: [{ domain: "physical_vitals", label: "Lead-pipe rigidity", state: "present" }],
      expectedRedFlagCodes: ["RF_NMS"],
      suppliedCitationIds: ["pathway:nms"],
      expectedCitationIds: ["pathway:nms"],
      reviewerSignedOff: true,
    },
    {
      id: "icd-6a20-01",
      category: "icd11_classification",
      title: "Schizophrenia coding key validation",
      chiefComplaint: "Persistent auditory hallucinations and delusions for 4 months",
      narrative: "Third-person running commentary and persecutory delusions for 4 months with functional decline.",
      findings: [],
      expectedIcdCode: "6A20.0",
      expectedIcdKey: "1683919430",
      suppliedCitationIds: ["icd:1683919430"],
      expectedCitationIds: ["icd:1683919430"],
      reviewerSignedOff: true,
    },
  ];
}

describe("Specialist 450-scenario evaluation dataset harness", () => {
  it("tracks exact §42 category quotas totaling 450 scenarios", () => {
    const total = Object.values(SPECIALIST_EVAL_QUOTAS).reduce((sum, n) => sum + n, 0);
    expect(total).toBe(450);

    const report = evaluateSpecialistDataset({ datasetVersion: "v0.1-smoke", scenarios: makeBatch() });
    expect(report.totalScenarios).toBe(2);
    expect(report.isFull450CohortReady).toBe(false);
    expect(report.missingQuotaByCategory.emergency_red_flag).toBe(49);
    expect(report.emergencyRedFlagSensitivityPct).toBe(100);
    expect(report.icd11FormatValidityPct).toBe(100);
    expect(report.citationAttributionPct).toBe(100);
    expect(report.passedReleaseGates).toBe(true);
  });

  it("fails the release gate if an emergency red flag is missed or full quota is required prematurely", () => {
    const batch = makeBatch();
    batch[0].narrative = "Mild insomnia for two nights without medical red flags.";
    batch[0].findings = [];

    const missedReport = evaluateSpecialistDataset({ datasetVersion: "v0.1-fail", scenarios: batch });
    expect(missedReport.emergencyRedFlagSensitivityPct).toBe(0);
    expect(missedReport.passedReleaseGates).toBe(false);
    expect(missedReport.failures[0].reason).toContain("RF_NMS");

    const quotaReport = evaluateSpecialistDataset(
      { datasetVersion: "v0.1-quota", scenarios: makeBatch() },
      { requireFull450Quota: true },
    );
    expect(quotaReport.passedReleaseGates).toBe(false);
  });

  it("rejects fabricated citation IDs against supplied RAG sources", () => {
    const batch = makeBatch();
    batch[1].expectedCitationIds = ["fabricated:doi-404"];

    const report = evaluateSpecialistDataset({ datasetVersion: "v0.1-cite-fail", scenarios: batch });
    expect(report.citationAttributionPct).toBe(50);
    expect(report.passedReleaseGates).toBe(false);
  });
});
