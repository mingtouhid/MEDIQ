import {
  Stethoscope, GraduationCap, BookOpen, ListTree, Pill, Wrench, FlaskConical, FolderOpen,
  LayoutDashboard, type LucideIcon,
} from "lucide-react";

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
  milestone: string;
};

/** The eight primary sections from the brief (section 3.1), plus Home. */
export const primaryNav: NavItem[] = [
  { key: "home", label: "Home", href: "/app", icon: LayoutDashboard, description: "Your dashboard", milestone: "M1" },
  { key: "clinical", label: "Clinical", href: "/app/clinical", icon: Stethoscope, description: "Case solver, pathways, formulation and documentation", milestone: "M3" },
  { key: "learn", label: "Learn", href: "/app/learn", icon: GraduationCap, description: "Topics, MCQs, viva, OSCE and revision", milestone: "M4" },
  { key: "knowledge", label: "Knowledge", href: "/app/knowledge", icon: BookOpen, description: "Curated psychiatry library", milestone: "Preview" },
  { key: "icd", label: "ICD-11", href: "/app/icd", icon: ListTree, description: "WHO ICD-11 search and diagnosis details", milestone: "Preview" },
  { key: "drugs", label: "Drugs", href: "/app/drugs", icon: Pill, description: "Monographs, interactions and monitoring", milestone: "M4" },
  { key: "tools", label: "Tools", href: "/app/tools", icon: Wrench, description: "MSE, rating scales and calculators", milestone: "M4" },
  { key: "research", label: "Research", href: "/app/research", icon: FlaskConical, description: "Literature, appraisal and evidence summaries", milestone: "Post-pilot" },
  { key: "workspace", label: "My Workspace", href: "/app/workspace", icon: FolderOpen, description: "Notes, bookmarks and saved items", milestone: "M1" },
];

/** Phones show four destinations plus "More" (brief 3.2: don't overcrowd the bottom bar). */
export const mobilePrimaryKeys = ["home", "clinical", "learn", "icd"] as const;

export function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}
