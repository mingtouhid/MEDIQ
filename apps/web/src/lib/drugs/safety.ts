export type DrugMonographSummary = {
  id: string;
  slug: string;
  generic_name: string;
  category: string;
  drug_class: string;
  qt_risk: "none" | "conditional" | "known" | "moderate";
  serotonergic_risk: "none" | "low" | "moderate" | "high";
  anticholinergic_burden: number;
  max_daily_mg_numeric?: number | null;
  max_daily_dose_label?: string | null;
};

export type DrugInteractionRule = {
  drug_a_slug: string;
  drug_b_slug: string;
  severity: "contraindicated" | "major" | "moderate" | "minor";
  clinical_significance: "significant" | "theoretical";
  mechanism_category: string;
  summary: string;
  management_guidance: string;
  source_reference: string;
};

export type RegimenPatientContext = {
  crClLt30?: boolean;
  hepaticImpairment?: boolean;
  pregnancyOrChildbearing?: boolean;
  elderly?: boolean;
  baselineQtcMs?: number | null;
};

export type SafetyAlertItem = {
  code: string;
  severity: "contraindicated" | "major" | "moderate" | "minor";
  significance: "significant" | "theoretical";
  title: string;
  summary: string;
  guidance: string;
  source: string;
  provenance: "deterministic_rule";
};

export type RegimenSafetyReport = {
  checkedDrugsCount: number;
  cumulativeAcbScore: number;
  qtRiskCount: number;
  serotonergicLoadCount: number;
  significantAlerts: SafetyAlertItem[];
  theoreticalAlerts: SafetyAlertItem[];
  monitoringChecklist: string[];
};

/**
 * Layer 1 Deterministic Medication Safety Engine (Blueprint §28, CLAUDE.md rule 5).
 * Runs purely against curated drug metadata and interaction rules — never an LLM.
 * Separates `significant` from `theoretical` alerts to prevent alert fatigue.
 */
export function evaluateRegimenSafety(params: {
  selectedEntries: Array<{ drug: DrugMonographSummary; plannedDailyMg?: number | null }>;
  interactions: DrugInteractionRule[];
  context: RegimenPatientContext;
}): RegimenSafetyReport {
  const { selectedEntries, interactions, context } = params;
  const alerts: SafetyAlertItem[] = [];

  // 1. Duplicate agent check
  const countsBySlug = new Map<string, number>();
  for (const e of selectedEntries) {
    countsBySlug.set(e.drug.slug, (countsBySlug.get(e.drug.slug) ?? 0) + 1);
  }
  for (const [slug, count] of countsBySlug.entries()) {
    if (count > 1) {
      const name = selectedEntries.find((x) => x.drug.slug === slug)?.drug.generic_name ?? slug;
      alerts.push({
        code: `DUP_${slug.toUpperCase()}`,
        severity: "major",
        significance: "significant",
        title: `Duplicate therapy: ${name} selected ${count} times`,
        summary: `Same generic molecule appears multiple times in the medication list.`,
        guidance: `Consolidate to a single intentional dose line before review.`,
        source: "Deterministic duplication guard",
        provenance: "deterministic_rule",
      });
    }
  }

  // Unique drugs for pairwise & cumulative checks
  const uniqueEntries = Array.from(new Map(selectedEntries.map((e) => [e.drug.slug, e])).values());
  const slugs = new Set(uniqueEntries.map((e) => e.drug.slug));

  // 2. Same-category therapeutic duplication alerts (antipsychotics / SSRI+SNRI / benzodiazepines)
  const antipsychotics = uniqueEntries.filter((e) => e.drug.category === "antipsychotics");
  if (antipsychotics.length >= 2) {
    alerts.push({
      code: "CLASS_DUP_AP",
      severity: "moderate",
      significance: "significant",
      title: `Antipsychotic polypharmacy (${antipsychotics.map((a) => a.drug.generic_name).join(" + ")})`,
      summary: "Multiple dopamine antagonists increase EPS, QTc, anticholinergic and metabolic risk.",
      guidance: "Verify whether temporary cross-taper is intentional; otherwise consolidate to monotherapy.",
      source: "NICE / Maudsley Antipsychotic Stewardship",
      provenance: "deterministic_rule",
    });
  }

  const monoamineAntidepressants = uniqueEntries.filter((e) => e.drug.category === "antidepressants");
  if (monoamineAntidepressants.length >= 2) {
    alerts.push({
      code: "CLASS_DUP_AD",
      severity: "major",
      significance: "significant",
      title: `Concurrent monoaminergic antidepressants (${monoamineAntidepressants.map((a) => a.drug.generic_name).join(" + ")})`,
      summary: "Combining multiple reuptake-inhibitor antidepressants markedly elevates serotonin toxicity risk without routine added benefit.",
      guidance: "Verify cross-taper plan vs duplicate prescription.",
      source: "BNF / Hunter Serotonin Toxicity Stewardship",
      provenance: "deterministic_rule",
    });
  }

  // 3. Pairwise curated interaction rules (symmetric lookup)
  const seenPairs = new Set<string>();
  for (const rule of interactions) {
    if (slugs.has(rule.drug_a_slug) && slugs.has(rule.drug_b_slug)) {
      const pairKey = [rule.drug_a_slug, rule.drug_b_slug].sort().join("::") + `::${rule.mechanism_category}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);
      const aName = uniqueEntries.find((e) => e.drug.slug === rule.drug_a_slug)?.drug.generic_name ?? rule.drug_a_slug;
      const bName = uniqueEntries.find((e) => e.drug.slug === rule.drug_b_slug)?.drug.generic_name ?? rule.drug_b_slug;
      alerts.push({
        code: `IX_${rule.mechanism_category.toUpperCase()}`,
        severity: rule.severity,
        significance: rule.clinical_significance,
        title: `${aName} + ${bName} (${rule.mechanism_category.replace("_", " ")})`,
        summary: rule.summary,
        guidance: rule.management_guidance,
        source: rule.source_reference,
        provenance: "deterministic_rule",
      });
    }
  }

  // 4. Additive QTc burden + Baseline ECG check
  const qtDrugs = uniqueEntries.filter((e) => e.drug.qt_risk === "known" || e.drug.qt_risk === "moderate" || e.drug.qt_risk === "conditional");
  const knownQtDrugs = uniqueEntries.filter((e) => e.drug.qt_risk === "known");
  if (knownQtDrugs.length >= 1 && context.baselineQtcMs && context.baselineQtcMs >= 470) {
    alerts.push({
      code: "QT_BASELINE_HIGH",
      severity: context.baselineQtcMs >= 500 ? "contraindicated" : "major",
      significance: "significant",
      title: `QTc-prolonging agent(s) with baseline QTc ${context.baselineQtcMs} ms`,
      summary: `${knownQtDrugs.map((d) => d.drug.generic_name).join(", ")} carry known Torsades risk alongside already prolonged ECG QTc.`,
      guidance: "Avoid high-risk QTc agents, check K+/Mg2+, and consult cardiology / switch to lower-QT agent (e.g. aripiprazole/sertraline context).",
      source: "CredibleMeds QT Prolongation Rules",
      provenance: "deterministic_rule",
    });
  } else if (knownQtDrugs.length >= 2 || (knownQtDrugs.length >= 1 && qtDrugs.length >= 2)) {
    alerts.push({
      code: "QT_ADDITIVE_STACK",
      severity: "major",
      significance: "significant",
      title: `Additive QTc prolongation risk (${qtDrugs.map((d) => d.drug.generic_name).join(" + ")})`,
      summary: "Multiple agents carrying QTc liability compound risk of Torsades de Pointes.",
      guidance: "Obtain baseline & steady-state ECG (Fridericia QTc) and maintain K+ > 4.0 mmol/L & Mg2+ > 1.8 mg/dL.",
      source: "CredibleMeds / MHRA",
      provenance: "deterministic_rule",
    });
  }

  // 5. Additive serotonergic stack check
  const highSero = uniqueEntries.filter((e) => e.drug.serotonergic_risk === "high");
  const modSero = uniqueEntries.filter((e) => e.drug.serotonergic_risk === "moderate");
  if (highSero.length >= 2 || (highSero.length >= 1 && modSero.length >= 1)) {
    const names = [...highSero, ...modSero].map((d) => d.drug.generic_name).join(" + ");
    alerts.push({
      code: "SERO_STACK",
      severity: highSero.length >= 2 ? "major" : "moderate",
      significance: highSero.length >= 2 ? "significant" : "theoretical",
      title: `Additive serotonergic exposure (${names})`,
      summary: "Stacked serotonergic drugs raise risk of tremor, diaphoresis, hyperreflexia and Hunter serotonin syndrome.",
      guidance: "Monitor closely after initiation or dose increases; screen concurrent OTC/analgesic/antibiotic interactors (tramadol, linezolid).",
      source: "Hunter Serotonin Toxicity Criteria",
      provenance: "deterministic_rule",
    });
  }

  // 6. Cumulative Anticholinergic Cognitive Burden (ACB)
  const cumulativeAcbScore = uniqueEntries.reduce((sum, e) => sum + (e.drug.anticholinergic_burden || 0), 0);
  if (cumulativeAcbScore >= 3) {
    alerts.push({
      code: "ACB_HIGH",
      severity: context.elderly ? "major" : "moderate",
      significance: "significant",
      title: `High Anticholinergic Cognitive Burden (ACB score = ${cumulativeAcbScore})`,
      summary: "Cumulative muscarinic blockade elevates delirium, falls, urinary retention, constipation and cognitive decline risk.",
      guidance: "Minimise anticholinergic burden particularly in older adults and patients on clozapine (paralytic ileus precaution!).",
      source: "AGS Beers Criteria / ACB Scale",
      provenance: "deterministic_rule",
    });
  }

  // 7. Dose ceiling checks & organ/special-population safeguards
  for (const e of uniqueEntries) {
    if (
      typeof e.plannedDailyMg === "number" &&
      e.plannedDailyMg > 0 &&
      typeof e.drug.max_daily_mg_numeric === "number" &&
      e.plannedDailyMg > e.drug.max_daily_mg_numeric
    ) {
      alerts.push({
        code: `DOSE_MAX_${e.drug.slug.toUpperCase()}`,
        severity: "major",
        significance: "significant",
        title: `${e.drug.generic_name}: ${e.plannedDailyMg} mg/day exceeds standard adult ceiling (${e.drug.max_daily_mg_numeric} mg/day)`,
        summary: `Entered total daily dose exceeds reference upper limit (${e.drug.max_daily_dose_label ?? e.drug.max_daily_mg_numeric + " mg/day"}).`,
        guidance: "Verify off-label specialist rationale, target plasma monitoring, ECG/organ safety, or adjust dose.",
        source: "Reference Prescribing Ceiling",
        provenance: "deterministic_rule",
      });
    }

    if (context.crClLt30 && e.drug.slug === "lithium") {
      alerts.push({
        code: "RENAL_LITHIUM_CONTRA",
        severity: "contraindicated",
        significance: "significant",
        title: "Lithium in severe renal impairment (CrCl < 30 mL/min)",
        summary: "Lithium is 100% renally excreted; severe CKD causes rapid neurotoxicity accumulation.",
        guidance: "Avoid initiating lithium; consult specialist & nephrology if already prescribed.",
        source: "FDA / NICE Bipolar Renal Contraindication",
        provenance: "deterministic_rule",
      });
    }

    if (context.pregnancyOrChildbearing && e.drug.slug === "sodium-valproate") {
      alerts.push({
        code: "PREG_VALPROATE_CONTRA",
        severity: "contraindicated",
        significance: "significant",
        title: "Sodium valproate in pregnancy / childbearing potential",
        summary: "Valproate carries ~10–11% major congenital malformation and ~30–40% neurodevelopmental impairment risk.",
        guidance: "Contraindicated in pregnancy for bipolar disorder; avoid in childbearing potential unless formal Pregnancy Prevention Programme conditions apply.",
        source: "MHRA / WHO / FDA Pregnancy Prevention Programme",
        provenance: "deterministic_rule",
      });
    }

    if (context.elderly && e.drug.slug === "escitalopram" && typeof e.plannedDailyMg === "number" && e.plannedDailyMg > 10) {
      alerts.push({
        code: "ELDERLY_ESCITALOPRAM_CAP",
        severity: "major",
        significance: "significant",
        title: "Escitalopram > 10 mg/day in older adult (>= 65 years)",
        summary: "Regulatory max recommended daily dose in adults >= 65 years is 10 mg/day due to dose-dependent QTc prolongation.",
        guidance: "Limit daily dose to <= 10 mg/day or obtain ECG justification / alternative SSRI.",
        source: "MHRA / FDA Escitalopram Dose Cap",
        provenance: "deterministic_rule",
      });
    }

    if (context.hepaticImpairment && e.drug.slug === "sodium-valproate") {
      alerts.push({
        code: "HEPATIC_VALPROATE",
        severity: "contraindicated",
        significance: "significant",
        title: "Valproate in hepatic impairment",
        summary: "Valproate is contraindicated in active hepatic disease due to idiosyncratic hepatotoxicity and hyperammonaemia.",
        guidance: "Choose renally/non-hepatically toxic alternatives (e.g. lithium if renal function intact) and check LFT/ammonia.",
        source: "FDA Valproate Hepatic Contraindication",
        provenance: "deterministic_rule",
      });
    }
  }

  const monitoringChecklist = new Set<string>();
  for (const e of uniqueEntries) {
    if (e.drug.slug === "lithium") monitoringChecklist.add("12h trough serum lithium, eGFR, Na+/K+, TSH & corrected Ca2+");
    if (e.drug.slug === "clozapine") monitoringChecklist.add("Mandatory ANC/CBC schedule, troponin/CRP (weeks 1–4) & proactive bowel monitoring");
    if (e.drug.slug === "sodium-valproate") monitoringChecklist.add("LFTs, CBC/platelets, weight & pregnancy prevention verification");
    if (e.drug.qt_risk === "known" || qtDrugs.length >= 2) monitoringChecklist.add("12-lead ECG (QTcF/QTcB) + serum K+ & Mg2+");
    if (e.drug.category === "antipsychotics") monitoringChecklist.add("BMI/waist, BP, fasting glucose/HbA1c, fasting lipids & AIMS/SAS/BARS EPS screen");
  }

  const severityOrder: Record<SafetyAlertItem["severity"], number> = {
    contraindicated: 0,
    major: 1,
    moderate: 2,
    minor: 3,
  };

  const sorted = alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return {
    checkedDrugsCount: uniqueEntries.length,
    cumulativeAcbScore,
    qtRiskCount: qtDrugs.length,
    serotonergicLoadCount: highSero.length + modSero.length,
    significantAlerts: sorted.filter((a) => a.significance === "significant"),
    theoreticalAlerts: sorted.filter((a) => a.significance === "theoretical"),
    monitoringChecklist: Array.from(monitoringChecklist),
  };
}
