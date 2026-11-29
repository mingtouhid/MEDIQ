/** What each upcoming section will contain, shown on its page until the module ships. Sourced from the brief. */
export const sectionPlans: Record<string, { points: string[]; safety?: string }> = {
  learn: {
    points: ["Clinical and academic topic modes", "MCQs and clinical vignettes", "Adaptive viva examiner with a structured rubric", "OSCE stations, flashcards and spaced revision", "Personal progress and weak-area tracking"],
    safety: "AI feedback is practice feedback, never a formal examination result.",
  },
  drugs: {
    points: ["Psychiatry drug monographs with sources and review dates", "Rule-based interaction, duplication and contraindication checks", "Monitoring requirements, QT and serotonergic risk"],
    safety: "Interaction checks use curated rules, never a language model alone.",
  },
  tools: {
    points: ["Digital Mental Status Examination", "Rating scales such as CIWA-Ar, COWS, YMRS, MADRS, HAM-D, BPRS and AIMS (licensing checked per scale)", "Clinical calculators: QTc, renal function, anion gap, corrected calcium and more"],
    safety: "Every score and calculation comes from tested, deterministic code.",
  },
  research: {
    points: ["PICO builder and literature search", "Evidence summaries from retrieved records only", "Critical appraisal worksheets and citation export"],
  },
};
