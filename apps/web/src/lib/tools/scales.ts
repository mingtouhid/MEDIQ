export type ScaleItemDef = {
  key: string;
  label: string;
  anchorHint: string;
  options: Array<{ score: number; text: string }>;
};

export type InteractiveScaleDef = {
  slug: "ciwa-ar" | "cows" | "ymrs" | "madrs" | "ham-d" | "bprs" | "aims" | "bars" | "sas";
  shortName: string;
  title: string;
  maxScore: number;
  scoringMode: "sum" | "mean" | "global_override";
  items: ScaleItemDef[];
};

const fivePoint = (labels: [string, string, string, string, string]) =>
  labels.map((text, score) => ({ score, text: `${score} — ${text}` }));

const eightPointBrief = (minLabel: string, midLabel: string, maxLabel: string) => [
  { score: 0, text: `0 — ${minLabel}` },
  { score: 1, text: "1" },
  { score: 2, text: "2" },
  { score: 3, text: `3 — ${midLabel}` },
  { score: 4, text: "4" },
  { score: 5, text: "5" },
  { score: 6, text: "6" },
  { score: 7, text: `7 — ${maxLabel}` },
];

export const INTERACTIVE_SCALES: Record<InteractiveScaleDef["slug"], InteractiveScaleDef> = {
  "ciwa-ar": {
    slug: "ciwa-ar",
    shortName: "CIWA-Ar",
    title: "Clinical Institute Withdrawal Assessment of Alcohol Scale, Revised",
    maxScore: 67,
    scoringMode: "sum",
    items: [
      { key: "nausea", label: "1. Nausea and vomiting", anchorHint: "0 no nausea to 7 constant nausea & retching", options: eightPointBrief("None", "Intermittent mild nausea", "Constant nausea & frequent vomiting") },
      { key: "tremor", label: "2. Tremor", anchorHint: "0 none to 7 severe even with arms not extended", options: eightPointBrief("No tremor", "Moderate with arms extended", "Severe even at rest") },
      { key: "sweats", label: "3. Paroxysmal sweats", anchorHint: "0 none to 7 drenching sweats", options: eightPointBrief("No sweat visible", "Beads on forehead", "Drenching sweats") },
      { key: "anxiety", label: "4. Anxiety", anchorHint: "0 at ease to 7 panic state", options: eightPointBrief("No anxiety", "Moderately anxious", "Equivalent to acute panic") },
      { key: "agitation", label: "5. Agitation", anchorHint: "0 normal activity to 7 paces/thrashes continuously", options: eightPointBrief("Normal activity", "Moderately fidgety", "Continuous pacing / thrashing") },
      { key: "tactile", label: "6. Tactile disturbances", anchorHint: "0 none to 7 continuous hallucinations", options: eightPointBrief("None", "Moderate itching/pins-and-needles", "Continuous tactile hallucinations") },
      { key: "auditory", label: "7. Auditory disturbances", anchorHint: "0 none to 7 continuous hallucinations", options: eightPointBrief("Not present", "Moderately harsh sounds", "Continuous auditory hallucinations") },
      { key: "visual", label: "8. Visual disturbances", anchorHint: "0 none to 7 continuous hallucinations", options: eightPointBrief("Not present", "Moderate photophobia / shadows", "Continuous visual hallucinations") },
      { key: "headache", label: "9. Headache / fullness in head", anchorHint: "0 absent to 7 extremely severe", options: eightPointBrief("Not present", "Moderate headache", "Extremely severe headache") },
      { key: "orientation", label: "10. Orientation and clouding of sensorium", anchorHint: "0 oriented (0–4)", options: fivePoint(["Oriented & serial additions intact", "Cannot do serial additions / date off", "Disoriented to date by <= 2 days", "Disoriented to date > 2 days", "Disoriented to place and/or person"]) },
    ],
  },
  cows: {
    slug: "cows",
    shortName: "COWS",
    title: "Clinical Opiate Withdrawal Scale",
    maxScore: 48,
    scoringMode: "sum",
    items: [
      { key: "pulse", label: "1. Resting pulse rate (bpm)", anchorHint: "Scored 0, 1, 2, or 4", options: [{ score: 0, text: "0 — <= 80 bpm" }, { score: 1, text: "1 — 81–100 bpm" }, { score: 2, text: "2 — 101–120 bpm" }, { score: 4, text: "4 — > 120 bpm" }] },
      { key: "sweating", label: "2. Sweating (past 30 min)", anchorHint: "0 to 4", options: fivePoint(["No chills/flushing", "Subjective chills/flushing", "Flushed or observable moistness", "Beads of sweat on face", "Sweat streaming off face"]) },
      { key: "restlessness", label: "3. Restlessness", anchorHint: "0, 1, 3, 5", options: [{ score: 0, text: "0 — Able to sit still" }, { score: 1, text: "1 — Difficulty sitting still" }, { score: 3, text: "3 — Frequent shifting / extraneous leg movement" }, { score: 5, text: "5 — Unable to sit still for a few seconds" }] },
      { key: "pupils", label: "4. Pupil size", anchorHint: "0, 1, 2, 5", options: [{ score: 0, text: "0 — Pinpoint or normal for room light" }, { score: 1, text: "1 — Possibly larger than normal" }, { score: 2, text: "2 — Moderately dilated" }, { score: 5, text: "5 — So dilated rim of iris barely visible" }] },
      { key: "ache", label: "5. Bone or joint aches", anchorHint: "0, 1, 2, 4", options: [{ score: 0, text: "0 — Not present" }, { score: 1, text: "1 — Mild diffuse discomfort" }, { score: 2, text: "2 — Severe diffuse aching" }, { score: 4, text: "4 — Rubbing joints/unable to sit still due to ache" }] },
      { key: "nose_eyes", label: "6. Runny nose or tearing", anchorHint: "0, 1, 2, 4", options: [{ score: 0, text: "0 — Not present" }, { score: 1, text: "1 — Nasal stuffiness / moist eyes" }, { score: 2, text: "2 — Nose running or tearing" }, { score: 4, text: "4 — Nose constantly running or tears streaming" }] },
      { key: "gi", label: "7. GI upset (past 30 min)", anchorHint: "0, 1, 2, 3, 5", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Stomach cramps" }, { score: 2, text: "2 — Nausea or loose stool" }, { score: 3, text: "3 — Vomiting or diarrhoea" }, { score: 5, text: "5 — Multiple episodes diarrhoea/vomiting" }] },
      { key: "tremor", label: "8. Tremor (outstretched hands)", anchorHint: "0, 1, 2, 4", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Tremor felt, not observed" }, { score: 2, text: "2 — Slight tremor observable" }, { score: 4, text: "4 — Gross tremor or muscle twitching" }] },
      { key: "yawning", label: "9. Yawning", anchorHint: "0, 1, 2, 4", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Yawning once or twice during exam" }, { score: 2, text: "2 — Three or more times" }, { score: 4, text: "4 — Several times per minute" }] },
      { key: "anxiety", label: "10. Anxiety or irritability", anchorHint: "0, 1, 2, 4", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Increasing irritability/anxiousness" }, { score: 2, text: "2 — Obviously irritable/anxious" }, { score: 4, text: "4 — Difficult participation due to severe irritability" }] },
      { key: "gooseflesh", label: "11. Gooseflesh skin", anchorHint: "0, 3, 5", options: [{ score: 0, text: "0 — Skin smooth" }, { score: 3, text: "3 — Piloerection felt or hairs standing on arms" }, { score: 5, text: "5 — Prominent piloerection" }] },
    ],
  },
  ymrs: {
    slug: "ymrs",
    shortName: "YMRS",
    title: "Young Mania Rating Scale",
    maxScore: 60,
    scoringMode: "sum",
    items: [
      { key: "mood", label: "1. Elevated mood", anchorHint: "0–4", options: fivePoint(["Absent", "Mildly/possibly increased", "Definite subjective elevation/optimistic", "Elevated, inappropriate to content, humorous", "Euphoric; inappropriate laughter/singing"]) },
      { key: "activity", label: "2. Increased motor activity–energy", anchorHint: "0–4", options: fivePoint(["Absent", "Subjectively increased", "Animated; gestures increased", "Excessive energy / hyperactive at times", "Motor excitement / continuous hyperactivity"]) },
      { key: "sexual", label: "3. Sexual interest", anchorHint: "0–4", options: fivePoint(["Normal", "Mildly increased", "Definite increase", "Spontaneous sexual content/preoccupation", "Overt sexual acts/gestures"]) },
      { key: "sleep", label: "4. Sleep", anchorHint: "0–4", options: fivePoint(["No decrease", "Sleeping up to 1h less than normal", "Decreased > 1h", "Reports decreased need for sleep", "Denies need for sleep"]) },
      { key: "irritability", label: "5. Irritability (double weighted: 0, 2, 4, 6, 8)", anchorHint: "0–8", options: [{ score: 0, text: "0 — Absent" }, { score: 2, text: "2 — Subjectively increased" }, { score: 4, text: "4 — Irritable at times during interview" }, { score: 6, text: "6 — Frequently irritable, curt" }, { score: 8, text: "8 — Hostile, uncooperative" }] },
      { key: "speech", label: "6. Speech rate and amount (double weighted: 0, 2, 4, 6, 8)", anchorHint: "0–8", options: [{ score: 0, text: "0 — No increase" }, { score: 2, text: "2 — Feels talkative" }, { score: 4, text: "4 — Increased rate/amount, verbose" }, { score: 6, text: "6 — Push; consistently increased, difficult to interrupt" }, { score: 8, text: "8 — Pressured, uninterruptible, continuous" }] },
      { key: "thought", label: "7. Language–thought disorder", anchorHint: "0–4", options: fivePoint(["Absent", "Circumstantial / mild distractibility", "Distractible, loses goal of thought, racing", "Flight of ideas, tangentiality, rhyming", "Incoherent; communication impossible"]) },
      { key: "content", label: "8. Thought content (double weighted: 0, 2, 4, 6, 8)", anchorHint: "0–8", options: [{ score: 0, text: "0 — Normal" }, { score: 2, text: "2 — Questionable plans/new interests" }, { score: 4, text: "4 — Special project(s) / hyperreligious" }, { score: 6, text: "6 — Grandiose/paranoid ideas, ideas of reference" }, { score: 8, text: "8 — Delusions / hallucinations" }] },
      { key: "aggression", label: "9. Disruptive–aggressive behaviour (double weighted: 0, 2, 4, 6, 8)", anchorHint: "0–8", options: [{ score: 0, text: "0 — Absent" }, { score: 2, text: "2 — Sarcastic, loud at times" }, { score: 4, text: "4 — Demanding; makes threats on ward" }, { score: 6, text: "6 — Threatens interviewer, shouting" }, { score: 8, text: "8 — Assaultive, destructive" }] },
      { key: "appearance", label: "10. Appearance", anchorHint: "0–4", options: fivePoint(["Appropriate dress/grooming", "Minimally unkempt", "Poorly groomed, overdressed", "Dishevelled, partly clothed, garish makeup", "Completely unkempt, bizarre garb"]) },
      { key: "insight", label: "11. Insight", anchorHint: "0–4", options: fivePoint(["Present; admits illness", "Possibly ill", "Admits behaviour change, denies illness", "Admits possible behaviour change, denies illness", "Denies any behaviour change"]) },
    ],
  },
  madrs: {
    slug: "madrs",
    shortName: "MADRS",
    title: "Montgomery–Asberg Depression Rating Scale",
    maxScore: 60,
    scoringMode: "sum",
    items: [
      { key: "apparent_sadness", label: "1. Apparent sadness", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "reported_sadness", label: "2. Reported sadness", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "inner_tension", label: "3. Inner tension", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "reduced_sleep", label: "4. Reduced sleep", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "reduced_appetite", label: "5. Reduced appetite", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "concentration", label: "6. Concentration difficulties", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "lassitude", label: "7. Lassitude", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "inability_to_feel", label: "8. Inability to feel", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "pessimistic_thoughts", label: "9. Pessimistic thoughts", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
      { key: "suicidal_thoughts", label: "10. Suicidal thoughts", anchorHint: "0–6", options: [0, 1, 2, 3, 4, 5, 6].map((s) => ({ score: s, text: `${s}` })) },
    ],
  },
  "ham-d": {
    slug: "ham-d",
    shortName: "HAM-D 17",
    title: "Hamilton Depression Rating Scale (17-item)",
    maxScore: 52,
    scoringMode: "sum",
    items: [
      { key: "depressed_mood", label: "1. Depressed mood", anchorHint: "0–4", options: fivePoint(["Absent", "Indicated on questioning", "Spontaneously reported", "Communicated non-verbally", "Virtually only feeling expressed"]) },
      { key: "guilt", label: "2. Feelings of guilt", anchorHint: "0–4", options: fivePoint(["Absent", "Self-reproach", "Ideas of guilt / past errors", "Present illness as punishment / delusions", "Hallucinations / accusatory guilt"]) },
      { key: "suicide", label: "3. Suicide", anchorHint: "0–4", options: fivePoint(["Absent", "Feels life not worth living", "Wishes were dead", "Suicidal ideation / gesture", "Attempts at suicide"]) },
      { key: "insomnia_early", label: "4. Insomnia early", anchorHint: "0–2", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Occasional difficulty (> 30 min)" }, { score: 2, text: "2 — Nightly difficulty" }] },
      { key: "insomnia_middle", label: "5. Insomnia middle", anchorHint: "0–2", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Restless/disturbed" }, { score: 2, text: "2 — Waking during night" }] },
      { key: "insomnia_late", label: "6. Insomnia late (EMA)", anchorHint: "0–2", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Waking early, returns to sleep" }, { score: 2, text: "2 — Unable to fall asleep again" }] },
      { key: "work_activities", label: "7. Work and activities", anchorHint: "0–4", options: fivePoint(["No difficulty", "Thoughts of incapacity/fatigue", "Loss of interest in activities", "Decrease in actual time/productivity", "Stopped working due to illness"]) },
      { key: "retardation", label: "8. Psychomotor retardation", anchorHint: "0–4", options: fivePoint(["Normal speech/thought", "Slight retardation", "Obvious retardation", "Interview difficult", "Complete stupor"]) },
      { key: "agitation", label: "9. Agitation", anchorHint: "0–4", options: fivePoint(["None", "Fidgetiness", "Playing with hands/hair", "Moving about, can't sit still", "Hand wringing, nail biting, pacing"]) },
      { key: "anxiety_psychic", label: "10. Anxiety (psychic)", anchorHint: "0–4", options: fivePoint(["No difficulty", "Subjective tension/irritability", "Worrying over minor matters", "Apprehensive attitude evident", "Fears expressed spontaneously"]) },
      { key: "anxiety_somatic", label: "11. Anxiety (somatic)", anchorHint: "0–4", options: fivePoint(["Absent", "Mild", "Moderate", "Severe", "Incapacitating"]) },
      { key: "gi_somatic", label: "12. Somatic symptoms (GI)", anchorHint: "0–2", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Loss of appetite, heavy abdomen" }, { score: 2, text: "2 — Difficulty eating without urging" }] },
      { key: "general_somatic", label: "13. Somatic symptoms (general fatigue)", anchorHint: "0–2", options: [{ score: 0, text: "0 — None" }, { score: 1, text: "1 — Heaviness / backaches / loss of energy" }, { score: 2, text: "2 — Clear-cut severe symptoms" }] },
      { key: "genital", label: "14. Genital symptoms (libido)", anchorHint: "0–2", options: [{ score: 0, text: "0 — Absent" }, { score: 1, text: "1 — Mild" }, { score: 2, text: "2 — Severe" }] },
      { key: "hypochondriasis", label: "15. Hypochondriasis", anchorHint: "0–4", options: fivePoint(["Not present", "Self-absorption (bodily)", "Preoccupation with health", "Frequent complaints / requests help", "Hypochondriacal delusions"]) },
      { key: "weight_loss", label: "16. Loss of weight", anchorHint: "0–2", options: [{ score: 0, text: "0 — No weight loss" }, { score: 1, text: "1 — Probable weight loss (< 1 kg/wk)" }, { score: 2, text: "2 — Definite weight loss" }] },
      { key: "insight", label: "17. Insight", anchorHint: "0–2", options: [{ score: 0, text: "0 — Acknowledges illness" }, { score: 1, text: "1 — Attributes to external food/overwork" }, { score: 2, text: "2 — Denies being ill at all" }] },
    ],
  },
  bprs: {
    slug: "bprs",
    shortName: "BPRS-18",
    title: "Brief Psychiatric Rating Scale (18-item)",
    maxScore: 126,
    scoringMode: "sum",
    items: [
      "1. Somatic concern", "2. Anxiety", "3. Emotional withdrawal", "4. Conceptual disorganisation",
      "5. Guilt feelings", "6. Tension", "7. Mannerisms & posturing", "8. Grandiosity",
      "9. Depressive mood", "10. Hostility", "11. Suspiciousness", "12. Hallucinatory behaviour",
      "13. Motor retardation", "14. Uncooperativeness", "15. Unusual thought content", "16. Blunted affect",
      "17. Excitement", "18. Disorientation",
    ].map((label, idx) => ({
      key: `bprs_${idx + 1}`,
      label,
      anchorHint: "1 not present .. 7 extremely severe",
      options: [1, 2, 3, 4, 5, 6, 7].map((score) => ({
        score,
        text: score === 1 ? "1 — Not present" : score === 4 ? "4 — Moderate" : score === 7 ? "7 — Extremely severe" : `${score}`,
      })),
    })),
  },
  aims: {
    slug: "aims",
    shortName: "AIMS",
    title: "Abnormal Involuntary Movement Scale",
    maxScore: 40,
    scoringMode: "sum",
    items: [
      { key: "facial", label: "1. Muscles of facial expression", anchorHint: "0 none .. 4 severe", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "lips", label: "2. Lips and perioral area", anchorHint: "0–4", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "jaw", label: "3. Jaw (biting, clenching, chewing)", anchorHint: "0–4", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "tongue", label: "4. Tongue (rate increase in movement)", anchorHint: "0–4", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "upper_limb", label: "5. Upper extremities (choreic/athetoid)", anchorHint: "0–4", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "lower_limb", label: "6. Lower extremities", anchorHint: "0–4", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "trunk", label: "7. Neck, shoulders, hips", anchorHint: "0–4", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "global_severity", label: "8. Global severity of abnormal movements", anchorHint: "0–4", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "incapacitation", label: "9. Incapacitation due to abnormal movements", anchorHint: "0–4", options: fivePoint(["None", "Minimal", "Mild", "Moderate", "Severe"]) },
      { key: "awareness", label: "10. Patient awareness & distress", anchorHint: "0–4", options: fivePoint(["No awareness", "Aware, no distress", "Aware, mild distress", "Aware, moderate distress", "Aware, severe distress"]) },
    ],
  },
  bars: {
    slug: "bars",
    shortName: "BARS",
    title: "Barnes Akathisia Rating Scale",
    maxScore: 5,
    scoringMode: "global_override",
    items: [
      { key: "objective", label: "1. Objective restlessness", anchorHint: "0–3", options: [{ score: 0, text: "0 — Absent" }, { score: 1, text: "1 — Fidgety/restless legs < half time" }, { score: 2, text: "2 — Characteristics present >= half time" }, { score: 3, text: "3 — Constant characteristic restlessness / unable to stay seated" }] },
      { key: "subjective_awareness", label: "2. Subjective awareness of restlessness", anchorHint: "0–3", options: [{ score: 0, text: "0 — Absent" }, { score: 1, text: "1 — Non-specific inner restlessness" }, { score: 2, text: "2 — Compulsion to move legs / inability to keep still" }, { score: 3, text: "3 — Intense compulsion to move / pace" }] },
      { key: "subjective_distress", label: "3. Subjective distress", anchorHint: "0–3", options: [{ score: 0, text: "0 — No distress" }, { score: 1, text: "1 — Mild" }, { score: 2, text: "2 — Moderate" }, { score: 3, text: "3 — Severe" }] },
      { key: "global", label: "4. Global clinical assessment of akathisia (determines severity band)", anchorHint: "0–5", options: [{ score: 0, text: "0 — Absent" }, { score: 1, text: "1 — Questionable" }, { score: 2, text: "2 — Mild akathisia" }, { score: 3, text: "3 — Moderate akathisia" }, { score: 4, text: "4 — Marked akathisia" }, { score: 5, text: "5 — Severe akathisia" }] },
    ],
  },
  sas: {
    slug: "sas",
    shortName: "SAS",
    title: "Simpson–Angus Extrapyramidal Side Effect Scale",
    maxScore: 4,
    scoringMode: "mean",
    items: [
      { key: "gait", label: "1. Gait (arm swing)", anchorHint: "0–4", options: fivePoint(["Normal", "Diminished arm swing", "Obvious decrease + rigidity", "Stiff shuffling", "Festinating/stooped"]) },
      { key: "arm_drop", label: "2. Arm dropping", anchorHint: "0–4", options: fivePoint(["Normal free fall", "Slightly slowed", "Moderate slowing", "Very stiff slow drop", "Remains suspended momentarily"]) },
      { key: "shoulder_shaking", label: "3. Shoulder shaking", anchorHint: "0–4", options: fivePoint(["Normal", "Slight stiffness", "Moderate stiffness", "Marked resistance", "Frozen / extreme rigidity"]) },
      { key: "elbow_rigidity", label: "4. Elbow rigidity", anchorHint: "0–4", options: fivePoint(["Normal", "Slight stiffness", "Moderate cogwheeling", "Marked rigidity", "Extreme stiffness"]) },
      { key: "wrist_rigidity", label: "5. Wrist rigidity / fixation", anchorHint: "0–4", options: fivePoint(["Normal", "Slight resistance", "Moderate", "Marked", "Extreme"]) },
      { key: "leg_pendulousness", label: "6. Leg pendulousness", anchorHint: "0–4", options: fivePoint(["Normal swing", "Slight dampening", "Moderate dampening", "Minimal swing", "No swing"]) },
      { key: "head_dropping", label: "7. Head dropping", anchorHint: "0–4", options: fivePoint(["Falls freely", "Slight slowing", "Moderate slowing", "Slow stiffness", "Remains suspended"]) },
      { key: "glabellar_tap", label: "8. Glabellar tap", anchorHint: "0–4", options: fivePoint(["0–5 blinks", "6–10 blinks", "11–15 blinks", "16–20 blinks", "> 20 continuous blinks"]) },
      { key: "tremor", label: "9. Tremor", anchorHint: "0–4", options: fivePoint(["Normal", "Mild finger tremor", "Obvious hand/limb", "Continuous moderate", "Severe coarse"]) },
      { key: "salivation", label: "10. Salivation", anchorHint: "0–4", options: fivePoint(["Normal", "Slight pooling", "Excessive pooling, subtle drooling", "Visible drooling", "Continuous drooling"]) },
    ],
  },
};

export type ScaleEvaluationResult = {
  slug: InteractiveScaleDef["slug"];
  rawScore: number;
  maxScore: number;
  severityBand: string;
  interpretation: string;
  screenPositive: boolean;
};

export function scoreInteractiveScale(
  slug: InteractiveScaleDef["slug"],
  responses: Record<string, number>,
): ScaleEvaluationResult {
  const def = INTERACTIVE_SCALES[slug];
  for (const item of def.items) {
    const val = responses[item.key];
    if (typeof val !== "number" || !item.options.some((o) => o.score === val)) {
      throw new Error(`Invalid or missing score for "${item.label}".`);
    }
  }

  const values = def.items.map((i) => responses[i.key]);
  const sum = values.reduce((a, b) => a + b, 0);

  if (slug === "ciwa-ar") {
    const band =
      sum >= 20
        ? "Severe alcohol withdrawal (>= 20) — high seizure / delirium tremens risk"
        : sum >= 9
          ? "Moderate alcohol withdrawal (9–19)"
          : "Minimal / mild withdrawal (< 9)";
    return {
      slug,
      rawScore: sum,
      maxScore: def.maxScore,
      severityBand: band,
      interpretation: `CIWA-Ar total ${sum}/67. ${band}. Reassess vitals and Wernicke thiamine needs deterministically.`,
      screenPositive: sum >= 9,
    };
  }

  if (slug === "cows") {
    const band =
      sum > 36
        ? "Severe opioid withdrawal (> 36)"
        : sum >= 25
          ? "Moderately severe withdrawal (25–36)"
          : sum >= 13
            ? "Moderate withdrawal (13–24)"
            : sum >= 5
              ? "Mild withdrawal (5–12)"
              : "Minimal / no active withdrawal (< 5)";
    return {
      slug,
      rawScore: sum,
      maxScore: def.maxScore,
      severityBand: band,
      interpretation: `COWS total ${sum}/48. ${band}. Typical buprenorphine induction threshold requires objective withdrawal (>= 8–12) to avoid precipitated withdrawal.`,
      screenPositive: sum >= 8,
    };
  }

  if (slug === "ymrs") {
    const band =
      sum >= 38
        ? "Severe mania (38–60)"
        : sum >= 26
          ? "Moderate mania (26–37)"
          : sum >= 20
            ? "Mild mania (20–25)"
            : sum >= 13
              ? "Hypomanic / subthreshold mania symptoms (13–19)"
              : "Minimal / euthymic range (0–12)";
    return {
      slug,
      rawScore: sum,
      maxScore: def.maxScore,
      severityBand: band,
      interpretation: `YMRS total ${sum}/60. ${band}.`,
      screenPositive: sum >= 13,
    };
  }

  if (slug === "madrs") {
    const band =
      sum >= 35
        ? "Severe depression (>= 35)"
        : sum >= 20
          ? "Moderate depression (20–34)"
          : sum >= 7
            ? "Mild depression (7–19)"
            : "Normal / minimal symptoms (0–6)";
    return {
      slug,
      rawScore: sum,
      maxScore: def.maxScore,
      severityBand: band,
      interpretation: `MADRS total ${sum}/60. ${band}. Note item 10 suicidal thoughts (${responses.suicidal_thoughts ?? 0}/6) separately from total sum.`,
      screenPositive: sum >= 20 || (responses.suicidal_thoughts ?? 0) >= 3,
    };
  }

  if (slug === "ham-d") {
    const band =
      sum >= 24
        ? "Severe depression (>= 24)"
        : sum >= 17
          ? "Moderate depression (17–23)"
          : sum >= 8
            ? "Mild depression (8–16)"
            : "Remission / normal range (0–7)";
    return {
      slug,
      rawScore: sum,
      maxScore: def.maxScore,
      severityBand: band,
      interpretation: `HAM-D 17 total ${sum}/52. ${band}.`,
      screenPositive: sum >= 17 || (responses.suicide ?? 0) >= 2,
    };
  }

  if (slug === "bprs") {
    const band =
      sum >= 53
        ? "Markedly to severely ill (>= 53)"
        : sum >= 41
          ? "Moderately ill (41–52)"
          : sum >= 31
            ? "Mildly ill (31–40)"
            : "Minimal / borderline (18–30)";
    return {
      slug,
      rawScore: sum,
      maxScore: def.maxScore,
      severityBand: band,
      interpretation: `BPRS-18 total ${sum}/126. ${band}.`,
      screenPositive: sum >= 31,
    };
  }

  if (slug === "aims") {
    const movementItems = [
      responses.facial,
      responses.lips,
      responses.jaw,
      responses.tongue,
      responses.upper_limb,
      responses.lower_limb,
      responses.trunk,
    ];
    const twoCount = movementItems.filter((v) => v >= 2).length;
    const threeCount = movementItems.filter((v) => v >= 3).length;
    const skPositive = twoCount >= 2 || threeCount >= 1;
    const band = skPositive
      ? "POSITIVE Schooler–Kane tardive dyskinesia screen (>= 2 moderate/mild areas or >= 1 moderate area >= 3)"
      : "Negative Schooler–Kane probable TD screen";
    return {
      slug,
      rawScore: sum,
      maxScore: def.maxScore,
      severityBand: band,
      interpretation: `AIMS sum (items 1–10) ${sum}/40. ${band}. Confirm persistence across >= 2 exams & exclude withdrawal dyskinesia/akathisia.`,
      screenPositive: skPositive,
    };
  }

  if (slug === "bars") {
    const g = responses.global;
    const band =
      g >= 4
        ? "Marked–severe akathisia (Global 4–5) — assess acute distress & suicide risk urgently"
        : g >= 2
          ? "Mild–moderate clinical akathisia (Global 2–3)"
          : g === 1
            ? "Questionable akathisia (Global 1)"
            : "Akathisia absent (Global 0)";
    return {
      slug,
      rawScore: g,
      maxScore: 5,
      severityBand: band,
      interpretation: `BARS Global ${g}/5 (Objective ${responses.objective}, Awareness ${responses.subjective_awareness}, Distress ${responses.subjective_distress}). ${band}.`,
      screenPositive: g >= 2,
    };
  }

  // SAS: mean of 10 items
  const mean = Number((sum / def.items.length).toFixed(2));
  const band =
    mean > 1.0
      ? "Marked–severe drug-induced parkinsonism (Mean > 1.0)"
      : mean >= 0.3
        ? "Clinically significant extrapyramidal signs (Mean 0.3–1.0)"
        : "Normal / minimal EPS (Mean < 0.3)";
  return {
    slug,
    rawScore: mean,
    maxScore: 4,
    severityBand: band,
    interpretation: `SAS mean score ${mean}/4.00 (raw sum ${sum}/40). ${band}.`,
    screenPositive: mean >= 0.3,
  };
}

export function interpretRestrictedExternalScore(
  slug: "panss" | "moca" | "mmse",
  score: number,
): ScaleEvaluationResult {
  if (slug === "panss") {
    if (score < 30 || score > 210) throw new Error("PANSS total must be between 30 and 210.");
    const band =
      score >= 95 ? "Markedly / severely ill (>= 95)" : score >= 75 ? "Moderately ill (75–94)" : score >= 58 ? "Mildly ill (58–74)" : "Borderline / minimal (30–57)";
    return {
      slug: "bprs",
      rawScore: score,
      maxScore: 210,
      severityBand: band,
      interpretation: `External licensed PANSS total ${score}/210 — ${band}.`,
      screenPositive: score >= 58,
    };
  }
  if (score < 0 || score > 30) throw new Error(`${slug.toUpperCase()} score must be between 0 and 30.`);
  if (slug === "moca") {
    const band = score >= 26 ? "Normal cognitive screen (>= 26)" : score >= 18 ? "Mild cognitive impairment range (18–25)" : "Moderate–severe cognitive impairment range (< 18)";
    return {
      slug: "bprs",
      rawScore: score,
      maxScore: 30,
      severityBand: band,
      interpretation: `External licensed MoCA score ${score}/30 — ${band}.`,
      screenPositive: score < 26,
    };
  }
  const band = score >= 24 ? "No significant impairment detected (24–30)" : score >= 18 ? "Mild impairment range (18–23)" : "Severe impairment range (<= 17)";
  return {
    slug: "bprs",
    rawScore: score,
    maxScore: 30,
    severityBand: band,
    interpretation: `External licensed MMSE score ${score}/30 — ${band}.`,
    screenPositive: score < 24,
  };
}
