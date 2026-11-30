import { primaryNav } from "@/config/navigation";

export type SearchItem = {
  id: string;
  label: string;
  hint: string;
  href: string;
  source: "section" | "case" | "pathway" | "drug" | "tool" | "note" | "bookmark" | "knowledge" | "icd11";
};

export const staticCommands: SearchItem[] = [
  ...primaryNav.map((n) => ({
    id: `nav-${n.key}`,
    label: n.label,
    hint: n.description,
    href: n.href,
    source: "section" as const,
  })),
  { id: "new-case", label: "New clinical case intake", hint: "Clinical", href: "/app/clinical/new", source: "section" },
  { id: "pathways", label: "12 Psychiatry pathways", hint: "Clinical", href: "/app/clinical/pathways", source: "section" },
  { id: "drug-checker", label: "Medication safety engine", hint: "Drugs", href: "/app/drugs/checker", source: "section" },
  { id: "calculators", label: "Psychiatric medical calculators", hint: "Tools", href: "/app/tools/calculators", source: "section" },
  { id: "mse", label: "Digital MSE", hint: "Tools", href: "/app/tools/mse", source: "section" },
  { id: "mcq", label: "MCQs & clinical vignettes", hint: "Learn", href: "/app/learn/mcq", source: "section" },
  { id: "viva", label: "Viva & OSCE simulator", hint: "Learn", href: "/app/learn/viva", source: "section" },
  { id: "notes", label: "My notes", hint: "Workspace", href: "/app/workspace/notes", source: "section" },
  { id: "bookmarks", label: "Bookmarks", hint: "Workspace", href: "/app/workspace/bookmarks", source: "section" },
  { id: "profile", label: "Profile settings", hint: "Settings", href: "/app/settings/profile", source: "section" },
  { id: "preferences", label: "Preferences", hint: "Settings", href: "/app/settings/preferences", source: "section" },
  { id: "security", label: "Security & authenticator", hint: "Settings", href: "/app/settings/security", source: "section" },
  { id: "privacy", label: "Privacy & data", hint: "Settings", href: "/app/settings/privacy", source: "section" },
];

export function filterStaticCommands(query: string): SearchItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return staticCommands;
  return staticCommands.filter((c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));
}

/** Escapes SQL LIKE/ILIKE wildcards so user queries match literal characters. */
export function escapeIlike(input: string): string {
  return input.replace(/[\\%_]/g, "\\$&");
}
