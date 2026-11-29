import { describe, expect, it } from "vitest";
import { ACADEMIC_SECTION_KEYS, CLINICAL_SECTION_KEYS, PSYCHIATRY_CATEGORIES } from "@/lib/knowledge/taxonomy";

describe("knowledge taxonomy", () => {
  it("defines all 24 Psychiatry taxonomy categories with unique slugs", () => {
    expect(PSYCHIATRY_CATEGORIES).toHaveLength(24);
    const slugs = new Set(PSYCHIATRY_CATEGORIES.map((c) => c.slug));
    expect(slugs.size).toBe(24);
  });

  it("defines distinct section templates for clinical and academic modes", () => {
    expect(CLINICAL_SECTION_KEYS.length).toBeGreaterThanOrEqual(6);
    expect(ACADEMIC_SECTION_KEYS.length).toBeGreaterThanOrEqual(5);
  });
});
