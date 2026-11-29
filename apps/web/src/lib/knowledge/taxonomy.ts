export type CategoryItem = {
  id?: string;
  slug: string;
  name: string;
};

/**
 * The 24 Psychiatry categories from Blueprint §26 (mirrors seeded content_categories).
 * Used as a read-only taxonomy display fallback when running in preview mode.
 */
export const PSYCHIATRY_CATEGORIES: CategoryItem[] = [
  { slug: "psychopathology", name: "Psychopathology" },
  { slug: "neuroanatomy-neurophysiology", name: "Neuroanatomy and neurophysiology" },
  { slug: "neurochemistry", name: "Neurochemistry" },
  { slug: "classification-systems", name: "Classification systems" },
  { slug: "psychotic-disorders", name: "Psychotic disorders" },
  { slug: "mood-disorders", name: "Mood disorders" },
  { slug: "anxiety-fear-disorders", name: "Anxiety and fear-related disorders" },
  { slug: "ocd-related-disorders", name: "OCD-related disorders" },
  { slug: "trauma-related-disorders", name: "Trauma-related disorders" },
  { slug: "dissociative-disorders", name: "Dissociative disorders" },
  { slug: "somatic-distress-disorders", name: "Somatic distress disorders" },
  { slug: "personality-disorders", name: "Personality disorders" },
  { slug: "neurodevelopmental-disorders", name: "Neurodevelopmental disorders" },
  { slug: "neurocognitive-disorders", name: "Neurocognitive disorders" },
  { slug: "substance-use-disorders", name: "Substance-use disorders" },
  { slug: "sleep-disorders", name: "Sleep disorders" },
  { slug: "sexual-health", name: "Sexual health" },
  { slug: "child-adolescent-psychiatry", name: "Child and adolescent psychiatry" },
  { slug: "geriatric-psychiatry", name: "Geriatric psychiatry" },
  { slug: "emergency-psychiatry", name: "Emergency psychiatry" },
  { slug: "psychopharmacology", name: "Psychopharmacology" },
  { slug: "psychotherapy", name: "Psychotherapy" },
  { slug: "forensic-psychiatry", name: "Forensic psychiatry" },
  { slug: "community-psychiatry", name: "Community psychiatry" },
];

export const CLINICAL_SECTION_KEYS = [
  { key: "overview", title: "Quick clinical overview" },
  { key: "features", title: "Key clinical features" },
  { key: "diagnostic_requirements", title: "Diagnostic requirements" },
  { key: "differential", title: "Differential diagnosis" },
  { key: "investigations", title: "Initial assessment & investigations" },
  { key: "management", title: "Management overview" },
  { key: "red_flags", title: "Red flags" },
  { key: "pearls", title: "Practical clinical pearls" },
] as const;

export const ACADEMIC_SECTION_KEYS = [
  { key: "definition", title: "Detailed definition & conceptual framework" },
  { key: "pathophysiology", title: "Pathophysiology & neurobiology" },
  { key: "classification", title: "Classification & diagnostic nuances" },
  { key: "evidence", title: "Evidence & rationale" },
  { key: "prognosis", title: "Complications, course & prognosis" },
  { key: "research", title: "Research developments & further reading" },
] as const;
