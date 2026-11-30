import type { CaseFindingState, FindingDomain, StructuredIntake } from "./shared";

export type ClinicalFindingRecord = {
  id?: string;
  domain: FindingDomain | string;
  label: string;
  state: CaseFindingState;
  evidence_excerpt?: string | null;
  clinician_confirmed?: boolean;
};

export type RedFlagAlert = {
  code: string;
  title: string;
  severity: "critical" | "high" | "moderate";
  pathwaySlug: string;
  pathwayTitle: string;
  rationale: string;
  immediateChecks: string[];
  matchedSignals: string[];
  provenance: "deterministic_rule";
};

export type MissingAssessmentPrompt = {
  domain: string;
  prompt: string;
  reason: string;
  state: "not_assessed" | "unknown" | "contradictory";
};

export type RuleEngineOutput = {
  riskLevel: "high" | "moderate" | "low";
  alerts: RedFlagAlert[];
  missingAssessments: MissingAssessmentPrompt[];
  contradictions: string[];
  suggestedIcdQueries: string[];
  deterministicProblemRepresentation: string;
  followUpQuestions: string[];
};

function gatherPositiveEvidenceText(
  narrative: string,
  chiefComplaint: string,
  intake: Partial<StructuredIntake>,
  findings: ClinicalFindingRecord[],
): string {
  // Only include explicitly confirmed/present evidence + narrative + intake text;
  // NEVER mix findings marked 'absent', 'not_assessed', or 'unknown' into positive pattern matching!
  const positiveFindings = findings
    .filter((f) => f.state === "present")
    .map((f) => `${f.label} ${f.evidence_excerpt ?? ""}`)
    .join(" ");

  return [
    chiefComplaint,
    narrative,
    intake.onset_duration,
    intake.mse_appearance_behaviour,
    intake.mse_speech,
    intake.mse_mood_affect,
    intake.mse_thought,
    intake.mse_perception,
    intake.mse_cognition,
    intake.past_psychiatric_history,
    intake.medical_history,
    intake.medication_history,
    intake.substance_history,
    intake.vitals_summary,
    positiveFindings,
  ]
    .filter(Boolean)
    .join(" \n ")
    .toLowerCase();
}

function matchKeywords(text: string, patterns: RegExp[]): string[] {
  const hits = new Set<string>();
  for (const re of patterns) {
    const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
    const globalRe = new RegExp(re.source, flags);
    for (const m of text.matchAll(globalRe)) {
      if (m[0]) hits.add(m[0].toLowerCase().trim());
    }
  }
  return Array.from(hits);
}

function hasExplicitPresentFinding(findings: ClinicalFindingRecord[], pattern: RegExp): boolean {
  return findings.some((f) => f.state === "present" && (pattern.test(f.label) || pattern.test(f.evidence_excerpt ?? "")));
}

function hasExplicitAbsentFinding(findings: ClinicalFindingRecord[], pattern: RegExp): boolean {
  return findings.some((f) => f.state === "absent" && pattern.test(f.label));
}

/**
 * Layer 1 Deterministic Clinical Safety Rules Engine (CLAUDE.md rule 5).
 * Runs pure rule-based triage without any language model.
 */
export function evaluateClinicalRules(params: {
  title: string;
  careSetting: string;
  ageBand: string;
  chiefComplaint: string;
  narrative: string;
  intake: Partial<StructuredIntake>;
  findings: ClinicalFindingRecord[];
}): RuleEngineOutput {
  const positiveText = gatherPositiveEvidenceText(params.narrative, params.chiefComplaint, params.intake, params.findings);
  const alerts: RedFlagAlert[] = [];
  const suggestedIcdQueries = new Set<string>();

  // 1. Acute suicidality / self-harm (respect explicit 'absent' toggle on suicidal risk unless contradictory/text flags plan)
  const explicitSuicidalPresent =
    params.intake.risk_suicidal_state === "present" ||
    hasExplicitPresentFinding(params.findings, /suicid|self[-\s]?harm|hanging|overdose/i);
  const explicitSuicidalAbsent =
    params.intake.risk_suicidal_state === "absent" &&
    hasExplicitAbsentFinding(params.findings, /suicid/i);

  const suicidalKeywords = explicitSuicidalAbsent
    ? []
    : matchKeywords(positiveText, [
        /\b(suicidal plan|active suicidal|intent to die|suicidal attempt|hanging|overdose|self-harm|cut wrist|pesticide ingestion)\b/i,
      ]);

  if (explicitSuicidalPresent || suicidalKeywords.length > 0) {
    suggestedIcdQueries.add("Suicidal ideation");
    alerts.push({
      code: "RF_SUICIDE",
      title: "Acute self-harm / suicide risk flag",
      severity: "critical",
      pathwaySlug: "suicidal-behaviour",
      pathwayTitle: "Suicidal behaviour and risk assessment",
      rationale: "Positive suicidal ideation, intent, plan or recent self-harm indicator detected in recorded case data.",
      immediateChecks: [
        "Verify medical clearance and toxicology if ingestion/overdose cannot be ruled out.",
        "Confirm observation level, lethal-means restriction and senior clinician consultation.",
      ],
      matchedSignals: explicitSuicidalPresent ? ["Suicidal risk flagged as present", ...suicidalKeywords] : suicidalKeywords,
      provenance: "deterministic_rule",
    });
  }

  // 2. Neuroleptic Malignant Syndrome (dopamine antagonist exposure + fever/rigidity/CK/dysautonomia)
  const dopamineAntagonist = matchKeywords(positiveText, [
    /\b(haloperidol|risperidone|olanzapine|quetiapine|chlorpromazine|fluphenazine|aripiprazole|amisulpride|zuclopenthixol|antipsychotic|neuroleptic|metoclopramide|prochlorperazine)\b/i,
  ]);
  const nmsFeatures = matchKeywords(positiveText, [
    /\b(lead[-\s]?pipe|rigidity|hyperthermia|high fever|fever|creatine kinase|elevated ck|rhabdomyolysis|autonomic instability|labile bp)\b/i,
  ]);
  if (dopamineAntagonist.length > 0 && nmsFeatures.length >= 2) {
    suggestedIcdQueries.add("Neuroleptic malignant syndrome");
    alerts.push({
      code: "RF_NMS",
      title: "Possible Neuroleptic Malignant Syndrome (NMS)",
      severity: "critical",
      pathwaySlug: "neuroleptic-malignant-syndrome",
      pathwayTitle: "Neuroleptic malignant syndrome (NMS)",
      rationale: "Dopamine receptor antagonist exposure co-occurs with systemic/neuromuscular red flags (rigidity/fever/CK/dysautonomia).",
      immediateChecks: [
        "Assess core temperature, lead-pipe rigidity, BP lability, and stat serum CK + renal function + potassium.",
        "Evaluate holding offending dopamine antagonists immediately pending urgent medical review.",
      ],
      matchedSignals: [...dopamineAntagonist, ...nmsFeatures],
      provenance: "deterministic_rule",
    });
  }

  // 3. Serotonin syndrome (serotonergic agent + clonus / hyperreflexia / diaphoresis / hyperthermia)
  const serotonergics = matchKeywords(positiveText, [
    /\b(ssri|snri|sertraline|fluoxetine|escitalopram|citalopram|paroxetine|fluvoxamine|venlafaxine|duloxetine|maoi|linezolid|tramadol|triptan|serotonergic|clomipramine)\b/i,
  ]);
  const serotoninSigns = matchKeywords(positiveText, [
    /\b(clonus|ocular clonus|hyperreflexia|hyperthermia|diaphoresis|shivering|tremor|myoclonus)\b/i,
  ]);
  if (serotonergics.length > 0 && serotoninSigns.length >= 2) {
    suggestedIcdQueries.add("Serotonin syndrome");
    alerts.push({
      code: "RF_SEROTONIN",
      title: "Possible Serotonin Toxicity / Syndrome",
      severity: "critical",
      pathwaySlug: "serotonin-syndrome",
      pathwayTitle: "Serotonin syndrome",
      rationale: "Serotonergic exposure coincides with neuromuscular hyperactivity (clonus/hyperreflexia) and autonomic signs.",
      immediateChecks: [
        "Apply Hunter Serotonin Toxicity Criteria (spontaneous/inducible/ocular clonus, hyperreflexia, fever).",
        "Review all overlapping serotonergic prescriptions/OTC agents and arrange emergency medical stabilisation if febrile or rigid.",
      ],
      matchedSignals: [...serotonergics, ...serotoninSigns],
      provenance: "deterministic_rule",
    });
  }

  // 4. Lithium toxicity (lithium + ataxia / coarse tremor / confusion / dysarthria / dehydration / renal)
  const onLithium = matchKeywords(positiveText, [/\b(lithium)\b/i]);
  const lithiumToxicSigns = matchKeywords(positiveText, [
    /\b(coarse tremor|ataxia|dysarthria|myoclonus|nystagmus|lithium level|supratherapeutic|nsaid|dehydration|vomiting|diarrhoea|diarrhea|renal)\b/i,
  ]);
  if (onLithium.length > 0 && lithiumToxicSigns.length > 0) {
    suggestedIcdQueries.add("Lithium");
    alerts.push({
      code: "RF_LITHIUM",
      title: "Possible Lithium Toxicity",
      severity: "critical",
      pathwaySlug: "lithium-toxicity",
      pathwayTitle: "Lithium toxicity",
      rationale: "Lithium exposure coincides with neurological, GI or renal-precipitant features.",
      immediateChecks: [
        "Order stat serum lithium (non-lithium-heparin tube), RFT/eGFR, electrolytes and ECG.",
        "Evaluate clinical neurotoxicity regardless of serum concentration in chronic users and consult nephrology if severe.",
      ],
      matchedSignals: [...onLithium, ...lithiumToxicSigns],
      provenance: "deterministic_rule",
    });
  }

  // 5. Delirium screen
  const deliriumFlag =
    params.intake.delirium_fluctuating_state === "present" ||
    hasExplicitPresentFinding(params.findings, /fluctuating attention|delirium/i);
  const deliriumSignals = matchKeywords(positiveText, [
    /\b(delirium|fluctuating|inattention|disorient|visual hallucination|acute confusion|waxing and waning)\b/i,
  ]);
  if (deliriumFlag || deliriumSignals.length > 0) {
    suggestedIcdQueries.add("Delirium");
    alerts.push({
      code: "RF_DELIRIUM",
      title: "Possible Delirium — urgent organic exclusion required",
      severity: "high",
      pathwaySlug: "delirium",
      pathwayTitle: "Delirium",
      rationale: "Acute onset or fluctuating disturbance in attention/awareness indicates potential underlying medical illness.",
      immediateChecks: [
        "Check SpO2, capillary glucose, vitals, infection markers, electrolytes and anticholinergic/withdrawal causes.",
        "Obtain collateral cognitive baseline before attributing symptoms to primary psychosis or dementia.",
      ],
      matchedSignals: deliriumFlag ? ["Fluctuating attention / delirium screen positive", ...deliriumSignals] : deliriumSignals,
      provenance: "deterministic_rule",
    });
  }

  // 6. Catatonia screen
  const catatoniaFlag =
    params.intake.catatonia_signs_state === "present" ||
    hasExplicitPresentFinding(params.findings, /cataton|mutism|waxy flexibility|stupor/i);
  const catatoniaSignals = matchKeywords(positiveText, [
    /\b(catatoni|mutism|stupor|waxy flexibility|posturing|negativism|echolalia|echopraxia)\b/i,
  ]);
  if (catatoniaFlag || catatoniaSignals.length > 0) {
    suggestedIcdQueries.add("Catatonia");
    alerts.push({
      code: "RF_CATATONIA",
      title: "Catatonic syndrome flags — screen for malignant features",
      severity: "high",
      pathwaySlug: "catatonia",
      pathwayTitle: "Catatonia",
      rationale: "Recorded psychomotor signs compatible with catatonia warrant formal Bush-Francis scoring and medical exclusion.",
      immediateChecks: [
        "Check fever, autonomic stability and serum CK to distinguish simple vs malignant catatonia / NMS.",
        "Avoid initiating typical/high-potency antipsychotics until NMS and catatonic vulnerability are evaluated.",
      ],
      matchedSignals: catatoniaFlag ? ["Catatonia signs flagged present", ...catatoniaSignals] : catatoniaSignals,
      provenance: "deterministic_rule",
    });
  }

  // 7. Alcohol withdrawal / Delirium Tremens risk
  const alcoholWithdrawalSignals = matchKeywords(positiveText, [
    /\b(alcohol withdrawal|delirium tremens|dt|withdrawal seizure|tremulousness|stopped drinking|heavy alcohol|last drink)\b/i,
  ]);
  if (alcoholWithdrawalSignals.length >= 2 || (/\balcohol\b/i.test(positiveText) && params.intake.substance_intox_withdrawal_state === "present")) {
    suggestedIcdQueries.add("Alcohol withdrawal");
    alerts.push({
      code: "RF_ETOH_WITHDRAWAL",
      title: "Alcohol withdrawal / Delirium Tremens triage",
      severity: "high",
      pathwaySlug: "alcohol-withdrawal",
      pathwayTitle: "Alcohol withdrawal",
      rationale: "Recent alcohol reduction/cessation with withdrawal/autonomic or seizure risk features.",
      immediateChecks: [
        "Administer thiamine prophylaxis prior to carbohydrate/glucose administration if nutritional risk.",
        "Monitor vital signs, electrolytes (Mg/K) and serial CIWA-Ar scores deterministically.",
      ],
      matchedSignals: alcoholWithdrawalSignals,
      provenance: "deterministic_rule",
    });
  }

  // 8. Opioid withdrawal / toxicity differentiation
  const opioidSignals = matchKeywords(positiveText, [
    /\b(opioid|heroin|morphine|fentanyl|tramadol|buprenorphine|methadone)\b/i,
    /\b(withdrawal|lacrimation|rhinorrhoea|rhinorrhea|piloerection|yawning|pinpoint pupils|respiratory depression)\b/i,
  ]);
  if (opioidSignals.length >= 2) {
    suggestedIcdQueries.add("Opioid withdrawal");
    alerts.push({
      code: "RF_OPIOID",
      title: "Opioid withdrawal / overdose differentiation",
      severity: /\b(pinpoint pupils|respiratory depression)\b/i.test(positiveText) ? "critical" : "high",
      pathwaySlug: "opioid-withdrawal",
      pathwayTitle: "Opioid withdrawal",
      rationale: "Opioid exposure with autonomic withdrawal or respiratory-depression toxicity markers.",
      immediateChecks: [
        "Verify airway/respiratory drive first (rule out opioid overdose before treating withdrawal).",
        "Score objective COWS signs before any buprenorphine consideration to prevent precipitated withdrawal.",
      ],
      matchedSignals: opioidSignals,
      provenance: "deterministic_rule",
    });
  }

  // 9. Acute agitation / aggression (respect explicit 'absent' toggle on aggression risk unless contradictory)
  const explicitAggressionPresent =
    params.intake.risk_aggression_state === "present" ||
    hasExplicitPresentFinding(params.findings, /agitation|aggression|violence/i);
  const explicitAggressionAbsent =
    params.intake.risk_aggression_state === "absent" &&
    hasExplicitAbsentFinding(params.findings, /agitation|aggression|violen/i);
  const agitationKeywords = explicitAggressionAbsent
    ? []
    : matchKeywords(positiveText, [
        /\b(acute agitation|psychomotor agitation|severe aggression|imminent harm|imminent violence|violent threat|assaultive|throwing (?:chairs|objects)|physical violence)\b/i,
      ]);

  if (explicitAggressionPresent || agitationKeywords.length > 0) {
    suggestedIcdQueries.add("Agitation");
    alerts.push({
      code: "RF_AGITATION",
      title: "Acute agitation / behavioural safety flag",
      severity: "high",
      pathwaySlug: "acute-agitation",
      pathwayTitle: "Acute agitation",
      rationale: "Recorded acute agitation or violence risk requires safety checks and rapid medical exclusion (glucose/hypoxia).",
      immediateChecks: [
        "Check capillary blood glucose, pulse oximetry and verbal de-escalation feasibility.",
      ],
      matchedSignals: explicitAggressionPresent ? ["Acute agitation / violence risk marked present", ...agitationKeywords] : agitationKeywords,
      provenance: "deterministic_rule",
    });
  }

  // 10. New-onset psychosis / mania / severe depression pathway links
  if (/\b(hallucination|delusion|first episode|psychosis|psychotic)\b/i.test(positiveText)) {
    suggestedIcdQueries.add("Schizophrenia");
    suggestedIcdQueries.add("Acute and transient psychotic disorder");
    if (!alerts.some((a) => a.pathwaySlug === "first-episode-psychosis")) {
      alerts.push({
        code: "RF_FEP_CHECK",
        title: "First-episode / acute psychosis medical-exclusion prompt",
        severity: "moderate",
        pathwaySlug: "first-episode-psychosis",
        pathwayTitle: "First-episode psychosis (FEP)",
        rationale: "Psychotic phenomena require documented medical/substance exclusion and baseline metabolic/ECG check.",
        immediateChecks: [
          "Verify onset timeline, substance screen, thyroid/metabolic labs and baseline ECG prior to antipsychotic initiation.",
        ],
        matchedSignals: matchKeywords(positiveText, [/\b(hallucination|delusion|psychosis|psychotic)\b/i]),
        provenance: "deterministic_rule",
      });
    }
  }
  if (/\b(mania|manic|decreased need for sleep|grandios|pressured speech)\b/i.test(positiveText)) {
    suggestedIcdQueries.add("Bipolar type I disorder");
  }
  if (/\b(depress|anhedonia|hopeless)\b/i.test(positiveText)) {
    suggestedIcdQueries.add("Depressive disorder");
  }

  // Missing-information & Contradiction checks (NEVER turn unassessed into absent)
  const missingAssessments: MissingAssessmentPrompt[] = [];
  const contradictions: string[] = [];

  for (const f of params.findings) {
    if (f.state === "contradictory") {
      contradictions.push(`${f.label}${f.evidence_excerpt ? ` (${f.evidence_excerpt})` : ""}`);
      missingAssessments.push({
        domain: f.domain,
        prompt: `Reconcile contradictory finding: ${f.label}`,
        reason: "Contradictory clinical evidence must be resolved with collateral or repeat exam rather than ignored.",
        state: "contradictory",
      });
    }
  }

  const checkDomainMissing = (
    predicate: (f: ClinicalFindingRecord) => boolean,
    fallbackMissing: boolean,
    domain: string,
    prompt: string,
    reason: string,
  ) => {
    const matched = params.findings.find(predicate);
    if (matched) {
      if (matched.state === "not_assessed" || matched.state === "unknown") {
        missingAssessments.push({ domain, prompt, reason, state: matched.state });
      }
    } else if (fallbackMissing) {
      missingAssessments.push({ domain, prompt, reason, state: "not_assessed" });
    }
  };

  checkDomainMissing(
    (f) => f.domain === "risk" && /suicid/i.test(f.label),
    true,
    "risk",
    "Document suicide / self-harm risk explicitly (present, absent or unknown)",
    "Active risk cannot be assumed absent unless explicitly assessed.",
  );
  checkDomainMissing(
    (f) => f.domain === "physical_vitals",
    !params.intake.vitals_summary?.trim(),
    "physical_vitals",
    "Record vital signs and focused medical/neurological screen",
    "Vital stability is required to rule out delirium, intoxication or toxidromes.",
  );
  checkDomainMissing(
    (f) => f.domain === "substance",
    !params.intake.substance_history?.trim(),
    "substance",
    "Clarify substance-use timeline and last exposure",
    "Substance intoxication or withdrawal frequently mimics primary psychiatric syndromes.",
  );
  checkDomainMissing(
    (f) => f.domain === "medication",
    !params.intake.medication_history?.trim(),
    "medication",
    "Verify current and recent medications (including non-psychiatric & OTC agents)",
    "Needed to screen NMS, serotonin toxicity, lithium toxicity and drug-induced psychosis.",
  );
  checkDomainMissing(
    (f) => f.domain === "mse" && /cognit/i.test(f.label),
    !params.intake.mse_cognition?.trim(),
    "mse",
    "Record orientation, attention and fluctuating course",
    "Essential to distinguish delirium or neurocognitive illness from functional disorders.",
  );

  // If depression is mentioned, prompt explicitly to assess lifetime mania/hypomania
  if (/\b(depress|anhedonia|low mood)\b/i.test(positiveText) && !/\b(mania|hypomania|no manic|bipolar)\b/i.test(positiveText)) {
    missingAssessments.push({
      domain: "history",
      prompt: "Screen lifetime history of mania or hypomania",
      reason: "Unassessed bipolarity changes diagnostic classification and antidepressant precautions.",
      state: "not_assessed",
    });
  }

  const riskLevel: "high" | "moderate" | "low" = alerts.some((a) => a.severity === "critical" || a.severity === "high")
    ? "high"
    : alerts.length > 0 || missingAssessments.length >= 3
      ? "moderate"
      : "low";

  const presentLabels = params.findings
    .filter((f) => f.state === "present")
    .slice(0, 6)
    .map((f) => f.label);

  const deterministicProblemRepresentation = [
    `Anonymised ${params.ageBand.replace("_", " ")} clinical presentation (${params.careSetting.replace("_", " ")})`,
    params.chiefComplaint ? `presenting with ${params.chiefComplaint}` : "",
    presentLabels.length > 0 ? `Key recorded findings: ${presentLabels.join("; ")}.` : "",
    alerts.some((a) => a.severity === "critical")
      ? `URGENT SAFETY FLAGS ACTIVE (${alerts.filter((a) => a.severity === "critical").map((a) => a.title).join(", ")}).`
      : "",
    missingAssessments.length > 0 ? `${missingAssessments.length} assessment item(s) remain unassessed or unknown.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    riskLevel,
    alerts,
    missingAssessments,
    contradictions,
    suggestedIcdQueries: Array.from(suggestedIcdQueries),
    deterministicProblemRepresentation,
    followUpQuestions: missingAssessments.slice(0, 6).map((m) => m.prompt),
  };
}
