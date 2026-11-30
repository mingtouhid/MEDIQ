export const DRUG_CATEGORIES = [
  { value: "antipsychotics", label: "Antipsychotics" },
  { value: "antidepressants", label: "Antidepressants" },
  { value: "mood_stabilisers", label: "Mood stabilisers" },
  { value: "anxiolytics", label: "Anxiolytics" },
  { value: "hypnotics", label: "Hypnotics" },
  { value: "antiepileptics", label: "Antiepileptics used in psychiatry" },
  { value: "substance_use", label: "Substance-use disorder treatments" },
  { value: "adhd", label: "ADHD medications" },
  { value: "emergency", label: "Emergency medications" },
  { value: "dementia", label: "Dementia medications" },
] as const;

export const DRUG_CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  DRUG_CATEGORIES.map((c) => [c.value, c.label]),
);
