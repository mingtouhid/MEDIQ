import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  axisLabelFromUri,
  entityKey,
  foundationIdFromUri,
  isValidCodeString,
  isValidFoundationId,
  isValidKey,
  normalizeRelease,
  stripMarkup,
} from "@/lib/icd/client";

describe("ICD helpers", () => {
  it("extracts the entity key from a WHO linearization URI", () => {
    expect(entityKey("http://id.who.int/icd/release/11/2026-01/mms/1456478153")).toBe("1456478153");
    expect(entityKey("http://id.who.int/icd/release/11/2026-01/mms/1456478153/unspecified")).toBe("1456478153/unspecified");
    expect(entityKey("http://id.who.int/icd/release/11/2026-01/mms/1456478153/other")).toBe("1456478153/other");
    expect(entityKey("http://id.who.int/icd/entity/1456478153")).toBeNull();
  });

  it("extracts and validates Foundation entity ids", () => {
    expect(foundationIdFromUri("http://id.who.int/icd/entity/1456478153")).toBe("1456478153");
    expect(foundationIdFromUri("http://id.who.int/icd/release/11/2026-01/mms/1456478153")).toBeNull();
    expect(isValidFoundationId("1456478153")).toBe(true);
    expect(isValidFoundationId("abc")).toBe(false);
  });

  it("accepts only numeric ids with the two WHO residual suffixes", () => {
    expect(isValidKey("1456478153")).toBe(true);
    expect(isValidKey("1456478153/unspecified")).toBe(true);
    expect(isValidKey("../../etc/passwd")).toBe(false);
    expect(isValidKey("123?x=1")).toBe(false);
  });

  it("validates postcoordinated code strings and normalizes releases", () => {
    expect(isValidCodeString("6A20.0&XK8G")).toBe(true);
    expect(isValidCodeString("6A20/6A21")).toBe(true);
    expect(isValidCodeString("../bad")).toBe(false);
    expect(isValidCodeString("6A20?q=1")).toBe(false);
    expect(normalizeRelease("2025-01")).toBe("2025-01");
    expect(normalizeRelease("9999-99")).toBe("2026-01");
  });

  it("formats postcoordination axis labels and removes highlight markup", () => {
    expect(axisLabelFromUri("http://id.who.int/icd/schema/specificAnatomy")).toBe("Specific Anatomy");
    expect(stripMarkup("<em class='found'>Bipolar</em> type I disorder")).toBe("Bipolar type I disorder");
    expect(stripMarkup(null)).toBe("");
  });
});
