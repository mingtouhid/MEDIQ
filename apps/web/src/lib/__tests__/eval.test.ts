import { describe, expect, it } from "vitest";
import { runMediqEvaluationSuite } from "@/lib/eval/runner";

describe("Phase 5 Clinical, Pharmacology, Calculator & AI Safety Evaluation Suite", () => {
  it("achieves 100% pass rate with zero critical failures across all 6 evaluation domains", () => {
    const report = runMediqEvaluationSuite("vitest-m5-gate");
    const failed = report.caseResults.filter((c) => !c.passed);

    expect(failed).toEqual([]);
    expect(report.totalScenarios).toBeGreaterThanOrEqual(25);
    expect(report.criticalFailures).toBe(0);
    expect(report.failedScenarios).toBe(0);
    expect(report.overallPassRatePct).toBe(100);

    for (const metric of report.domainMetrics) {
      expect(metric.total).toBeGreaterThan(0);
      expect(metric.criticalFailures).toBe(0);
      expect(metric.passRatePct).toBe(100);
    }
  });
});
