export type CalcResult = {
  valueLabel: string;
  band: string;
  severity: "normal" | "caution" | "warning" | "critical";
  details: string[];
  assumptions: string[];
  limitations: string[];
};

export function calculateBmi(weightKg: number, heightCm: number): CalcResult {
  if (!(weightKg > 0 && heightCm > 40)) throw new Error("Enter valid positive weight (kg) and height (> 40 cm).");
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  const rounded = Number(bmi.toFixed(1));

  let band = "Normal (WHO global)";
  let severity: CalcResult["severity"] = "normal";
  if (bmi < 18.5) {
    band = "Underweight (< 18.5)";
    severity = "caution";
  } else if (bmi >= 30) {
    band = "Obesity (>= 30.0)";
    severity = "warning";
  } else if (bmi >= 25) {
    band = "Overweight WHO global (Obesity I >= 25.0 in South Asian cutoffs)";
    severity = "caution";
  } else if (bmi >= 23) {
    band = "Normal global / Overweight risk in South Asian populations (23.0–24.9)";
    severity = "caution";
  }

  return {
    valueLabel: `${rounded} kg/m²`,
    band,
    severity,
    details: [
      `Weight: ${weightKg} kg · Height: ${heightCm} cm`,
      "Monitor longitudinal weight trajectory closely on olanzapine, clozapine, quetiapine and valproate.",
    ],
    assumptions: ["WHO adult BMI = weight(kg) / height(m)^2"],
    limitations: ["Does not distinguish lean muscle mass from adiposity; use age/sex centiles in children/adolescents."],
  };
}

export function calculateRenalFunction(params: {
  ageYears: number;
  sex: "female" | "male";
  serumCreatinineMgDl: number;
  weightKg: number;
}): CalcResult {
  const { ageYears, sex, serumCreatinineMgDl, weightKg } = params;
  if (!(ageYears >= 18 && ageYears <= 115 && serumCreatinineMgDl > 0.1 && weightKg > 15)) {
    throw new Error("Enter adult age (>= 18), weight > 15 kg and serum creatinine > 0.1 mg/dL.");
  }

  // CKD-EPI 2021 Race-Free eGFR (mL/min/1.73m2)
  const kappa = sex === "female" ? 0.7 : 0.9;
  const alpha = sex === "female" ? -0.241 : -0.302;
  const scrOverK = serumCreatinineMgDl / kappa;
  const egfr =
    142 *
    Math.pow(Math.min(scrOverK, 1), alpha) *
    Math.pow(Math.max(scrOverK, 1), -1.2) *
    Math.pow(0.9938, ageYears) *
    (sex === "female" ? 1.012 : 1);

  // Cockcroft-Gault CrCl (mL/min)
  const crclRaw = ((140 - ageYears) * weightKg) / (72 * serumCreatinineMgDl);
  const crcl = sex === "female" ? crclRaw * 0.85 : crclRaw;

  const egfrR = Math.round(egfr);
  const crclR = Math.round(crcl);

  let band = "Preserved renal function (>= 60)";
  let severity: CalcResult["severity"] = "normal";
  if (crcl < 30 || egfr < 30) {
    band = "Severe renal impairment (< 30) — lithium contraindicated / strict dose cuts required";
    severity = "critical";
  } else if (crcl < 60 || egfr < 60) {
    band = "Moderate impairment (30–59) — renal dosing review needed";
    severity = "warning";
  }

  return {
    valueLabel: `eGFR ${egfrR} mL/min/1.73m² · CrCl ${crclR} mL/min`,
    band,
    severity,
    details: [
      `CKD-EPI 2021 eGFR: ${egfrR} mL/min/1.73m²`,
      `Cockcroft–Gault CrCl (actual body weight ${weightKg} kg): ${crclR} mL/min`,
    ],
    assumptions: ["Steady-state serum creatinine", "CKD-EPI 2021 race-free formula & standard Cockcroft–Gault"],
    limitations: [
      "Invalid in rapidly changing acute kidney injury (AKI), extreme muscle mass, pregnancy, or obesity without IBW/adjusted BW review.",
    ],
  };
}

export function calculateDrugDoseAdjustment(params: {
  agent: "lithium" | "risperidone" | "venlafaxine" | "escitalopram" | "lorazepam" | "gabapentin";
  crClMlMin: number;
  hepaticImpairment: "none" | "mild_moderate" | "severe";
}): CalcResult {
  const { agent, crClMlMin, hepaticImpairment } = params;
  if (!(crClMlMin >= 0 && crClMlMin <= 250)) throw new Error("Enter valid CrCl (0–250 mL/min).");

  let band = "Standard adult reference dosing range (verify individual clinical context)";
  let severity: CalcResult["severity"] = "normal";
  const details: string[] = [];

  if (agent === "lithium") {
    if (crClMlMin < 30) {
      band = "CONTRAINDICATED / Extreme toxicity risk in severe renal failure";
      severity = "critical";
      details.push("Avoid lithium or consult specialist psychiatry + nephrology if life-essential.");
    } else if (crClMlMin < 60) {
      band = "Reduce starting/maintenance dose ~25–50% & monitor 12h serum lithium tightly";
      severity = "warning";
      details.push("Renal clearance drops proportionally with GFR; avoid NSAIDs/thiazides/ACEi.");
    } else {
      details.push("Not hepatically cleared; titrate via 12h trough serum lithium (0.6–0.8 / 0.8–1.0 mmol/L).");
    }
  } else if (agent === "risperidone") {
    if (crClMlMin < 30 || hepaticImpairment !== "none") {
      band = "Start low (0.5 mg BID or daily) and titrate slowly";
      severity = "warning";
      details.push("Both renal impairment (active 9-OH-risperidone) and hepatic disease elevate free/active exposure.");
    }
  } else if (agent === "venlafaxine") {
    if (crClMlMin < 30) {
      band = "Reduce total daily dose by ~25–50%";
      severity = "warning";
    }
    if (hepaticImpairment !== "none") {
      band = "Reduce total daily dose by ~50% (or avoid if severe cirrhosis)";
      severity = "warning";
    }
  } else if (agent === "escitalopram") {
    if (hepaticImpairment !== "none") {
      band = "Maximum recommended dose 10 mg/day in hepatic impairment";
      severity = "warning";
      details.push("Avoid > 10 mg/day due to impaired clearance and QTc prolongation risk.");
    } else if (crClMlMin < 30) {
      band = "Use caution and conservative titration in CrCl < 30 mL/min";
      severity = "caution";
    }
  } else if (agent === "lorazepam") {
    band = "Glucuronidated (LOT agent) — minimal hepatic accumulation; watch sedation/encephalopathy";
    severity = hepaticImpairment === "severe" ? "caution" : "normal";
    details.push("Beware precipitating hepatic encephalopathy in decompensated cirrhosis.");
  } else if (agent === "gabapentin") {
    if (crClMlMin < 15) {
      band = "Severe renal reduction (typically 100–300 mg/day max)";
      severity = "critical";
    } else if (crClMlMin < 30) {
      band = "Renal CrCl 15–29: typical total daily range 200–700 mg/day";
      severity = "warning";
    } else if (crClMlMin < 60) {
      band = "Renal CrCl 30–59: typical total daily range 400–1400 mg/day";
      severity = "caution";
    }
  }

  return {
    valueLabel: `${agent.toUpperCase()} · CrCl ${crClMlMin} mL/min · Hepatic: ${hepaticImpairment}`,
    band,
    severity,
    details: details.length ? details : ["Monitor tolerability and symptom/level feedback closely."],
    assumptions: ["Reference monograph adjustment rules; non-prescriptive educational support only"],
    limitations: ["Consult official institutional formulary, Child-Pugh staging, and interacting drugs before prescribing."],
  };
}

export function calculateCorrectedCalcium(totalCalciumMgDl: number, albuminGDl: number): CalcResult {
  if (!(totalCalciumMgDl > 0 && albuminGDl > 0.5 && albuminGDl < 7)) {
    throw new Error("Enter calcium (mg/dL) > 0 and albumin (g/dL) 0.5–7.0.");
  }
  const corrected = Number((totalCalciumMgDl + 0.8 * (4.0 - albuminGDl)).toFixed(2));
  let band = "Normal corrected calcium (8.5–10.5 mg/dL)";
  let severity: CalcResult["severity"] = "normal";
  if (corrected > 12.0) {
    band = "Severe hypercalcaemia (> 12.0 mg/dL) — urgent medical workup";
    severity = "critical";
  } else if (corrected > 10.5) {
    band = "Hypercalcaemia (10.6–12.0 mg/dL) — check PTH / lithium effect";
    severity = "warning";
  } else if (corrected < 8.5) {
    band = "Hypocalcaemia (< 8.5 mg/dL) — evaluate tetany / QTc risk";
    severity = "warning";
  }

  return {
    valueLabel: `${corrected} mg/dL`,
    band,
    severity,
    details: [`Measured Ca: ${totalCalciumMgDl} mg/dL · Albumin: ${albuminGDl} g/dL`],
    assumptions: ["Payne formula: Corrected Ca = Measured Ca + 0.8 × (4.0 − Albumin g/dL)"],
    limitations: ["Ionised calcium measurement is gold standard in acid-base disturbances or critical illness."],
  };
}

export function calculateAnionGap(params: {
  sodium: number;
  chloride: number;
  bicarbonate: number;
  albuminGDl?: number;
}): CalcResult {
  const { sodium, chloride, bicarbonate, albuminGDl } = params;
  if (!(sodium > 80 && chloride > 50 && bicarbonate > 1)) {
    throw new Error("Enter valid electrolyte values in mEq/L (mmol/L).");
  }
  const ag = Number((sodium - (chloride + bicarbonate)).toFixed(1));
  const albCorr =
    typeof albuminGDl === "number" && albuminGDl > 0
      ? Number((ag + 2.5 * (4.0 - albuminGDl)).toFixed(1))
      : null;
  const activeAg = albCorr ?? ag;

  let band = "Normal anion gap (8–12 mEq/L)";
  let severity: CalcResult["severity"] = "normal";
  if (activeAg > 20) {
    band = "Markedly elevated High Anion Gap (> 20) — urgent metabolic acidosis / toxic ingestion screen";
    severity = "critical";
  } else if (activeAg > 12) {
    band = "Elevated Anion Gap (> 12 mEq/L) — consider GOLDMARK causes";
    severity = "warning";
  } else if (activeAg < 4) {
    band = "Low Anion Gap (< 4 mEq/L) — evaluate hypoalbuminaemia, lithium toxicity (cationic) or lab artefact";
    severity = "caution";
  }

  const deltaGap = activeAg > 12 ? Number(((activeAg - 12) / Math.max(24 - bicarbonate, 0.5)).toFixed(2)) : null;

  return {
    valueLabel: albCorr !== null ? `AG ${ag} · Albumin-corrected ${albCorr} mEq/L` : `${ag} mEq/L`,
    band,
    severity,
    details: [
      deltaGap !== null && bicarbonate < 22 ? `Delta-delta ratio estimate: ${deltaGap}` : "Standard equation: Na − (Cl + HCO3)",
      "Note: Severe lithium levels can lower the anion gap slightly (unmeasured cation).",
    ],
    assumptions: ["Normal unadjusted AG reference ~8–12 mEq/L without potassium included"],
    limitations: ["Always interpret alongside venous/arterial pH, lactate, ketones and osmolar gap in suspected poisoning."],
  };
}

export function interpretAbg(params: { ph: number; paco2MmHg: number; hco3MmolL: number }): CalcResult {
  const { ph, paco2MmHg, hco3MmolL } = params;
  if (!(ph >= 6.5 && ph <= 7.8 && paco2MmHg >= 5 && paco2MmHg <= 150 && hco3MmolL >= 1 && hco3MmolL <= 70)) {
    throw new Error("Enter physiological ABG values (pH 6.5–7.8, PaCO2 5–150 mmHg, HCO3 1–70 mmol/L).");
  }

  let primary = "Near-normal acid-base balance";
  let severity: CalcResult["severity"] = "normal";
  const details: string[] = [];

  if (ph < 7.35) {
    severity = ph < 7.2 ? "critical" : "warning";
    if (paco2MmHg > 45 && hco3MmolL < 22) {
      primary = "Mixed respiratory and metabolic acidaemia";
    } else if (paco2MmHg > 45) {
      primary = "Primary respiratory acidosis (consider oversedation / opioid toxicity / hypoventilation)";
    } else if (hco3MmolL < 22) {
      const winters = 1.5 * hco3MmolL + 8;
      primary = "Primary metabolic acidosis";
      details.push(`Winter's expected PaCO2: ${(winters - 2).toFixed(0)}–${(winters + 2).toFixed(0)} mmHg (actual ${paco2MmHg}).`);
      if (paco2MmHg > winters + 2) details.push("PaCO2 > Winter's prediction: concomitant respiratory acidosis present.");
      if (paco2MmHg < winters - 2) details.push("PaCO2 < Winter's prediction: concomitant respiratory alkalosis present.");
    } else {
      primary = "Acidaemia — verify specimen consistency";
    }
  } else if (ph > 7.45) {
    severity = ph > 7.58 ? "critical" : "warning";
    if (paco2MmHg < 35 && hco3MmolL > 26) {
      primary = "Mixed respiratory and metabolic alkalaemia";
    } else if (paco2MmHg < 35) {
      primary = "Primary respiratory alkalosis (evaluate anxiety/panic hyperventilation vs PE/salicylate/sepsis!)";
    } else if (hco3MmolL > 26) {
      primary = "Primary metabolic alkalosis";
    }
  } else if (paco2MmHg > 45 || paco2MmHg < 35 || hco3MmolL < 22 || hco3MmolL > 26) {
    primary = "Normal pH with abnormal PaCO2/HCO3 — probable mixed disorder or full compensation";
    severity = "caution";
  }

  return {
    valueLabel: `pH ${ph.toFixed(2)} · PaCO2 ${paco2MmHg} · HCO3 ${hco3MmolL}`,
    band: primary,
    severity,
    details: details.length ? details : ["Check anion gap and clinical oxygenation alongside acid-base pattern."],
    assumptions: ["Reference ranges: pH 7.35–7.45, PaCO2 35–45 mmHg, HCO3 22–26 mmol/L", "Winter's formula for metabolic acidosis compensation"],
    limitations: ["Check Henderson–Hasselbalch consistency & clinical presentation before treating empirically."],
  };
}

export function calculateQtc(params: { qtMs: number; heartRateBpm: number; sex: "female" | "male" }): CalcResult {
  const { qtMs, heartRateBpm, sex } = params;
  if (!(qtMs >= 180 && qtMs <= 900 && heartRateBpm >= 25 && heartRateBpm <= 220)) {
    throw new Error("Enter valid QT interval (180–900 ms) and heart rate (25–220 bpm).");
  }

  const rrSec = 60 / heartRateBpm;
  const bazett = Math.round(qtMs / Math.sqrt(rrSec));
  const fridericia = Math.round(qtMs / Math.cbrt(rrSec));

  const prolongedThreshold = sex === "female" ? 470 : 450;
  const borderlineThreshold = sex === "female" ? 450 : 440;
  const referenceQtc = heartRateBpm < 60 || heartRateBpm > 100 ? fridericia : bazett;

  let band = `Normal QTc (< ${borderlineThreshold} ms)`;
  let severity: CalcResult["severity"] = "normal";
  if (referenceQtc >= 500 || bazett >= 500) {
    band = "CRITICAL QTc >= 500 ms — high Torsades de Pointes risk; review QT-prolonging drugs & ECG urgently";
    severity = "critical";
  } else if (referenceQtc >= prolongedThreshold) {
    band = `Prolonged QTc (>= ${prolongedThreshold} ms) — hold/avoid adding QT-prolonging psychotropics`;
    severity = "warning";
  } else if (referenceQtc >= borderlineThreshold) {
    band = "Borderline QTc — correct K+/Mg2+ and repeat ECG after titration";
    severity = "caution";
  }

  return {
    valueLabel: `Fridericia ${fridericia} ms · Bazett ${bazett} ms`,
    band,
    severity,
    details: [
      `RR interval: ${rrSec.toFixed(3)} s (${heartRateBpm} bpm)`,
      heartRateBpm > 100 || heartRateBpm < 60
        ? "Heart rate outside 60–100 bpm: Fridericia is more accurate than Bazett (Bazett over-corrects tachycardia)."
        : "At resting heart rate 60–100 bpm, Bazett and Fridericia closely agree.",
    ],
    assumptions: ["QTcB = QT / sqrt(RR)", "QTcF = QT / cbrt(RR)", "Adult sex thresholds applied"],
    limitations: ["Wide QRS (> 120 ms, bundle branch block or pacing) inflates raw QT; use JT/modified QT adjustment externally."],
  };
}

export function interpretElectrolytes(params: { sodium: number; potassium: number; magnesiumMgDl: number }): CalcResult {
  const { sodium, potassium, magnesiumMgDl } = params;
  if (!(sodium >= 90 && sodium <= 190 && potassium >= 1.5 && potassium <= 9 && magnesiumMgDl >= 0.3 && magnesiumMgDl <= 6)) {
    throw new Error("Enter physiological Na+ (mmol/L), K+ (mmol/L), Mg2+ (mg/dL).");
  }

  const findings: string[] = [];
  let severity: CalcResult["severity"] = "normal";

  if (sodium < 125) {
    findings.push(`Severe hyponatraemia (Na ${sodium}): seizure/cerebral oedema risk; evaluate SSRI/carbamazepine SIADH or psychogenic polydipsia; limit chronic Na+ correction rate (<= 8 mmol/L per 24h) to avoid osmotic demyelination.`);
    severity = "critical";
  } else if (sodium < 135) {
    findings.push(`Mild-moderate hyponatraemia (Na ${sodium}): screen SIADH medications (SSRIs, SNRIs, carbamazepine, oxcarbazepine).`);
    severity = severity === "normal" ? "warning" : severity;
  } else if (sodium > 145) {
    findings.push(`Hypernatraemia (Na ${sodium}): check water loss / lithium-induced nephrogenic diabetes insipidus.`);
    severity = sodium > 155 ? "critical" : "warning";
  }

  if (potassium < 3.5) {
    findings.push(`Hypokalaemia (K+ ${potassium}): potentiates QTc prolongation & Torsades risk with antipsychotics/citalopram.`);
    severity = potassium < 3.0 ? "critical" : severity === "normal" ? "warning" : severity;
  } else if (potassium > 5.2) {
    findings.push(`Hyperkalaemia (K+ ${potassium}): obtain immediate ECG and check AKI / rhabdomyolysis (NMS!).`);
    severity = potassium >= 6.0 ? "critical" : "warning";
  }

  if (magnesiumMgDl < 1.7) {
    findings.push(`Hypomagnesaemia (Mg ${magnesiumMgDl} mg/dL): worsens K+ repletion & Torsades risk and common in alcohol withdrawal.`);
    if (severity === "normal") severity = "caution";
  }

  return {
    valueLabel: `Na ${sodium} · K ${potassium} mmol/L · Mg ${magnesiumMgDl} mg/dL`,
    band: findings.length === 0 ? "Electrolytes within standard reference limits" : findings[0],
    severity,
    details: findings.length ? findings : ["Na 135–145 mmol/L, K 3.5–5.1 mmol/L, Mg 1.7–2.4 mg/dL within reference."],
    assumptions: ["Reference limits: Na 135–145, K 3.5–5.1 mmol/L, Mg 1.7–2.4 mg/dL"],
    limitations: ["Check serum osmolarity, urine Na+/osmolarity and correction rate limits before IV electrolyte replacement."],
  };
}

const CPZ_PER_MG: Record<string, { cpzFactor: number; label: string }> = {
  haloperidol: { cpzFactor: 50, label: "Haloperidol (2 mg ≈ 100 mg CPZ eq)" },
  risperidone: { cpzFactor: 50, label: "Risperidone (2 mg ≈ 100 mg CPZ eq)" },
  olanzapine: { cpzFactor: 20, label: "Olanzapine (5 mg ≈ 100 mg CPZ eq)" },
  quetiapine: { cpzFactor: 1.33, label: "Quetiapine (75 mg ≈ 100 mg CPZ eq)" },
  aripiprazole: { cpzFactor: 13.33, label: "Aripiprazole (7.5 mg ≈ 100 mg CPZ eq)" },
  clozapine: { cpzFactor: 2, label: "Clozapine (50 mg ≈ 100 mg CPZ eq)" },
};

const DIAZEPAM_PER_MG: Record<string, { factor: number; label: string }> = {
  lorazepam: { factor: 10, label: "Lorazepam (1 mg ≈ 10 mg diazepam eq)" },
  clonazepam: { factor: 20, label: "Clonazepam (0.5 mg ≈ 10 mg diazepam eq)" },
  alprazolam: { factor: 20, label: "Alprazolam (0.5 mg ≈ 10 mg diazepam eq)" },
  chlordiazepoxide: { factor: 0.4, label: "Chlordiazepoxide (25 mg ≈ 10 mg diazepam eq)" },
};

export function calculateDoseEquivalents(params: {
  mode: "antipsychotic_cpz" | "benzodiazepine_diazepam";
  agent: string;
  dailyMg: number;
}): CalcResult {
  if (!(params.dailyMg > 0 && params.dailyMg <= 5000)) {
    throw new Error("Enter positive daily dose in mg.");
  }
  if (params.mode === "antipsychotic_cpz") {
    const entry = CPZ_PER_MG[params.agent];
    if (!entry) throw new Error("Unsupported antipsychotic agent.");
    const cpz = Math.round(params.dailyMg * entry.cpzFactor);
    const olanzEq = Number((cpz / 20).toFixed(1));
    return {
      valueLabel: `≈ ${cpz} mg/day CPZ eq (≈ ${olanzEq} mg/day olanzapine eq)`,
      band: cpz >= 1000 ? "High antipsychotic exposure (>= 1000 mg CPZ eq) — review polypharmacy & ECG/EPS" : "Approximate teaching equivalence",
      severity: cpz >= 1000 ? "warning" : "normal",
      details: [entry.label],
      assumptions: ["Gardner / Woods consensus teaching approximate equivalents (oral)"],
      limitations: [
        "Approximate teaching comparison ONLY — never perform unmonitored 1:1 clinical cross-tapers solely from equivalence tables (receptor affinity & hepatic CYP differences vary widely).",
      ],
    };
  }

  const entry = DIAZEPAM_PER_MG[params.agent];
  if (!entry) throw new Error("Unsupported benzodiazepine agent.");
  const dzp = Number((params.dailyMg * entry.factor).toFixed(1));
  return {
    valueLabel: `≈ ${dzp} mg/day diazepam equivalent`,
    band: "Approximate oral cross-taper reference (reduce cautiously when switching)",
    severity: dzp >= 40 ? "warning" : "normal",
    details: [entry.label],
    assumptions: ["Ashton / BNF oral benzodiazepine teaching equivalents"],
    limitations: [
      "Half-lives, active metabolites (e.g. cirrhosis safety with lorazepam) and incomplete cross-tolerance differ across patients; apply clinical reductions.",
    ],
  };
}
