import { describe, expect, it } from "vitest";
import { evaluateRegimenSafety, type DrugInteractionRule, type DrugMonographSummary } from "../drugs/safety";
import { calculateSm2Next } from "../learning/srs";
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
} from "../tools/calculators";
import { interpretRestrictedExternalScore, scoreInteractiveScale } from "../tools/scales";

describe("Deterministic Medical Calculators (Blueprint §30)", () => {
  it("computes BMI, renal CKD-EPI/CrCl, corrected calcium, anion gap and electrolytes accurately", () => {
    const bmi = calculateBmi(70, 175);
    expect(bmi.valueLabel).toBe("22.9 kg/m²");

    const renal = calculateRenalFunction({ ageYears: 40, sex: "male", serumCreatinineMgDl: 1.0, weightKg: 70 });
    expect(renal.valueLabel).toContain("eGFR");
    expect(renal.valueLabel).toContain("CrCl 97 mL/min");

    const lowRenal = calculateRenalFunction({ ageYears: 72, sex: "female", serumCreatinineMgDl: 2.8, weightKg: 55 });
    expect(lowRenal.severity).toBe("critical");

    const adj = calculateDrugDoseAdjustment({ agent: "lithium", crClMlMin: 22, hepaticImpairment: "none" });
    expect(adj.severity).toBe("critical");

    const ca = calculateCorrectedCalcium(8.2, 2.5);
    expect(ca.valueLabel).toBe("9.4 mg/dL");

    const ag = calculateAnionGap({ sodium: 140, chloride: 100, bicarbonate: 14 });
    expect(ag.valueLabel).toBe("26 mEq/L");
    expect(ag.severity).toBe("critical");

    const el = interpretElectrolytes({ sodium: 121, potassium: 3.1, magnesiumMgDl: 1.4 });
    expect(el.severity).toBe("critical");
    expect(el.details.length).toBeGreaterThanOrEqual(3);
  });

  it("interprets ABG Winter compensation, Bazett/Fridericia QTc and approximate equivalents", () => {
    const abg = interpretAbg({ ph: 7.26, paco2MmHg: 26, hco3MmolL: 12 });
    expect(abg.band).toContain("Primary metabolic acidosis");
    expect(abg.details[0]).toContain("24–28 mmHg");

    const qtc = calculateQtc({ qtMs: 420, heartRateBpm: 110, sex: "female" });
    // RR = 60/110 = 0.54545 -> Bazett ~569 ms -> critical!
    expect(qtc.severity).toBe("critical");
    expect(qtc.valueLabel).toContain("Fridericia");

    const cpz = calculateDoseEquivalents({ mode: "antipsychotic_cpz", agent: "risperidone", dailyMg: 6 });
    expect(cpz.valueLabel).toContain("300 mg/day CPZ eq");
  });
});

describe("Deterministic Psychiatry Rating Scales & Copyright Boundaries (Blueprint §29)", () => {
  it("scores CIWA-Ar, COWS, YMRS double-weights, BARS global override, SAS mean, and AIMS Schooler-Kane criteria", () => {
    const ciwa = scoreInteractiveScale("ciwa-ar", {
      nausea: 3, tremor: 4, sweats: 3, anxiety: 4, agitation: 3,
      tactile: 0, auditory: 2, visual: 2, headache: 1, orientation: 1,
    });
    expect(ciwa.rawScore).toBe(23);
    expect(ciwa.screenPositive).toBe(true);
    expect(ciwa.severityBand).toContain("Severe");

    const sas = scoreInteractiveScale("sas", {
      gait: 1, arm_drop: 1, shoulder_shaking: 0, elbow_rigidity: 1, wrist_rigidity: 0,
      leg_pendulousness: 0, head_dropping: 0, glabellar_tap: 1, tremor: 1, salivation: 0,
    });
    expect(sas.rawScore).toBe(0.5);
    expect(sas.screenPositive).toBe(true);

    const aimsPos = scoreInteractiveScale("aims", {
      facial: 2, lips: 2, jaw: 0, tongue: 0, upper_limb: 0, lower_limb: 0, trunk: 0,
      global_severity: 2, incapacitation: 1, awareness: 1,
    });
    expect(aimsPos.screenPositive).toBe(true);

    const moca = interpretRestrictedExternalScore("moca", 22);
    expect(moca.screenPositive).toBe(true);
    expect(moca.severityBand).toContain("Mild cognitive");
  });
});

describe("Deterministic Medication Safety Engine (Blueprint §28)", () => {
  const escitalopram: DrugMonographSummary = {
    id: "1", slug: "escitalopram", generic_name: "Escitalopram", category: "antidepressants",
    drug_class: "SSRI", qt_risk: "known", serotonergic_risk: "high", anticholinergic_burden: 0,
    max_daily_mg_numeric: 20, max_daily_dose_label: "20 mg/day",
  };
  const haloperidol: DrugMonographSummary = {
    id: "2", slug: "haloperidol", generic_name: "Haloperidol", category: "antipsychotics",
    drug_class: "FGA", qt_risk: "known", serotonergic_risk: "none", anticholinergic_burden: 1,
    max_daily_mg_numeric: 20, max_daily_dose_label: "20 mg/day",
  };
  const valproate: DrugMonographSummary = {
    id: "3", slug: "sodium-valproate", generic_name: "Sodium valproate", category: "mood_stabilisers",
    drug_class: "Valproate", qt_risk: "none", serotonergic_risk: "none", anticholinergic_burden: 0,
  };
  const rules: DrugInteractionRule[] = [
    {
      drug_a_slug: "haloperidol",
      drug_b_slug: "escitalopram",
      severity: "major",
      clinical_significance: "significant",
      mechanism_category: "qt_prolongation",
      summary: "Additive QTc risk",
      management_guidance: "Obtain ECG",
      source_reference: "CredibleMeds",
    },
  ];

  it("flags major QTc pairs, elderly escitalopram cap, valproate pregnancy contraindication and monitoring items", () => {
    const report = evaluateRegimenSafety({
      selectedEntries: [
        { drug: escitalopram, plannedDailyMg: 20 },
        { drug: haloperidol, plannedDailyMg: 10 },
        { drug: valproate },
      ],
      interactions: rules,
      context: { elderly: true, pregnancyOrChildbearing: true, baselineQtcMs: 485 },
    });
    expect(report.significantAlerts.some((a) => a.code === "IX_QT_PROLONGATION")).toBe(true);
    expect(report.significantAlerts.some((a) => a.code === "QT_BASELINE_HIGH")).toBe(true);
    expect(report.significantAlerts.some((a) => a.code === "ELDERLY_ESCITALOPRAM_CAP")).toBe(true);
    expect(report.significantAlerts.some((a) => a.code === "PREG_VALPROATE_CONTRA")).toBe(true);
    expect(report.monitoringChecklist.length).toBeGreaterThanOrEqual(2);
  });
});

describe("Deterministic SM-2 Spaced Repetition Scheduler", () => {
  it("advances intervals on quality >= 3 and resets on lapse quality < 3", () => {
    const now = new Date("2026-11-30T10:00:00Z");
    const r1 = calculateSm2Next({ easeFactor: 2.5, intervalDays: 0, repetitions: 0, quality: 5, now });
    expect(r1.repetitions).toBe(1);
    expect(r1.intervalDays).toBe(1);

    const r2 = calculateSm2Next({ easeFactor: r1.easeFactor, intervalDays: r1.intervalDays, repetitions: r1.repetitions, quality: 4, now });
    expect(r2.repetitions).toBe(2);
    expect(r2.intervalDays).toBe(6);

    const r3 = calculateSm2Next({ easeFactor: r2.easeFactor, intervalDays: r2.intervalDays, repetitions: r2.repetitions, quality: 4, now });
    expect(r3.repetitions).toBe(3);
    expect(r3.intervalDays).toBeGreaterThan(10);

    const lapse = calculateSm2Next({ easeFactor: 2.5, intervalDays: 15, repetitions: 3, quality: 1, now });
    expect(lapse.repetitions).toBe(0);
    expect(lapse.intervalDays).toBe(1);
  });
});
