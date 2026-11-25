import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { entityKey, isValidKey, stripMarkup } from "@/lib/icd/client";

describe("ICD helpers", () => {
  it("extracts the entity key from a WHO linearization URI", () => {
    expect(entityKey("http://id.who.int/icd/release/11/2026-01/mms/1456478153")).toBe("1456478153");
    expect(entityKey("http://id.who.int/icd/release/11/2026-01/mms/1456478153/unspecified")).toBe("1456478153/unspecified");
    expect(entityKey("http://id.who.int/icd/release/11/2026-01/mms/1456478153/other")).toBe("1456478153/other");
    expect(entityKey("http://id.who.int/icd/entity/1456478153")).toBeNull();
  });

  it("accepts only numeric ids with the two WHO residual suffixes", () => {
    expect(isValidKey("1456478153")).toBe(true);
    expect(isValidKey("1456478153/unspecified")).toBe(true);
    expect(isValidKey("../../etc/passwd")).toBe(false);
    expect(isValidKey("123?x=1")).toBe(false);
  });

  it("removes highlight markup without changing words", () => {
    expect(stripMarkup("<em class='found'>Bipolar</em> type I disorder")).toBe("Bipolar type I disorder");
    expect(stripMarkup(null)).toBe("");
  });
});
