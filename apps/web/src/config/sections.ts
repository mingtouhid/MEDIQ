/** What each section will contain, shown on its page until the module ships. Sourced from the brief. */
export const sectionPlans: Record<string, { points: string[]; safety?: string }> = {
  clinical: {
    points: [
      "Structured and free-text psychiatric case intake",
      "Findings recorded as present, absent, unknown, not assessed or contradictory, with provenance",
      "Missing-information detection and targeted follow-up questions",
      "Ranked differential with evidence for and against, and dangerous alternatives",
      "12 specialist-reviewed pathways, from first-episode psychosis to lithium toxicity",
      "Documentation drafts that stay drafts until a clinician accepts them",
    ],
    safety: "MEDIQ never diagnoses, prescribes, orders investigations or signs documents. A qualified clinician reviews every output.",
  },
  learn: {
    points: ["Clinical and academic topic modes", "MCQs and clinical vignettes", "Adaptive viva examiner with a structured rubric", "OSCE stations, flashcards and spaced revision", "Personal progress and weak-area tracking"],
    safety: "AI feedback is practice feedback, never a formal examination result.",
  },
  knowledge: {
    points: ["Psychiatry library across 24 topic areas", "Every item with author, reviewer, version and next-review date", "Sources and citations on every clinically significant claim", "Links to ICD-11 entities, drugs and pathways"],
  },
  icd: {
    points: ["WHO ICD-11 MMS search by code, term and synonym", "Entity pages with hierarchy, inclusions, exclusions and coding notes", "WHO Embedded Coding Tool with postcoordination", "Release and language shown on every result"],
    safety: "Any code MEDIQ suggests is a suggestion for clinician verification. WHO content is shown unaltered.",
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
