import { z } from "zod";

export const pathwayMetadataSchema = z.object({
  pathwayId: z.string().uuid(),
  title: z.string().trim().min(2).max(160),
  summary: z.string().trim().min(10).max(800),
  severity_tier: z.enum(["emergency", "urgent", "specialist"]),
});

export const pathwayRedFlagSchema = z.object({
  trigger: z.string().trim().min(2).max(400),
  action: z.string().trim().min(2).max(600),
});

export const pathwayBranchSchema = z.object({
  step: z.string().trim().min(2).max(300),
  options: z.array(z.string().trim().min(2).max(500)).min(1).max(12),
});

export const pathwayInvestigationSchema = z.object({
  name: z.string().trim().min(2).max(240),
  urgency: z.string().trim().min(2).max(60),
  rationale: z.string().trim().min(2).max(500),
});

export const pathwayManagementSchema = z.object({
  phase: z.string().trim().min(2).max(160),
  option: z.string().trim().min(2).max(700),
});

export const pathwayIcdLinkSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^\d{1,12}(\/(unspecified|other))?$/)
    .optional(),
  code: z.string().trim().min(2).max(120).optional(),
  title: z.string().trim().min(2).max(300),
});

export const pathwayReferenceSchema = z.object({
  title: z.string().trim().min(2).max(300),
  publisher: z.string().trim().min(2).max(200),
  licence: z.string().trim().min(2).max(200),
});

export const pathwayDetailsSchema = z.object({
  pathwayId: z.string().uuid(),
  entry_criteria: z.array(z.string().trim().min(2).max(500)).min(1).max(20),
  initial_assessment: z.array(z.string().trim().min(2).max(500)).min(1).max(25),
  monitoring: z.array(z.string().trim().min(2).max(500)).min(1).max(25),
  escalation_criteria: z.array(z.string().trim().min(2).max(500)).min(1).max(20),
  red_flags: z.array(pathwayRedFlagSchema).min(1).max(20),
  decision_branches: z.array(pathwayBranchSchema).min(1).max(20),
  investigations: z.array(pathwayInvestigationSchema).max(25),
  management_options: z.array(pathwayManagementSchema).min(1).max(25),
  linked_icd_entities: z.array(pathwayIcdLinkSchema).min(1).max(20),
  references_meta: z.array(pathwayReferenceSchema).min(1).max(20),
});

export type PathwayDetailsInput = z.infer<typeof pathwayDetailsSchema>;

export function splitNonEmptyLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Flags seeded placeholder annotations that a specialist reviewer must resolve
 * (e.g. unverified publisher licences or provisional WHO ICD-11 hierarchy notes)
 * before publishing a clinical pathway into live RAG retrieval.
 */
export function findPathwayVerificationFlags(pathway: {
  linked_icd_entities: Array<{ key?: string; code?: string; title: string }>;
  references_meta: Array<{ title: string; publisher?: string; licence: string }>;
}): string[] {
  const warnings: string[] = [];

  for (const icd of pathway.linked_icd_entities) {
    if (/check\s+who|verify\s+who/i.test(icd.title)) {
      warnings.push(`Verify WHO ICD-11 mapping: ${icd.code ? `${icd.code} · ` : ""}${icd.title}`);
    }
  }

  for (const ref of pathway.references_meta) {
    if (/verify\s+publisher\s+terms/i.test(ref.licence)) {
      warnings.push(`Confirm citation licence/terms: ${ref.title}`);
    }
  }

  return warnings;
}
