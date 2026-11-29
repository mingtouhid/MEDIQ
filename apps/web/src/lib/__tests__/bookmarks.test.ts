import { describe, expect, it } from "vitest";
import { bookmarkHref } from "@/lib/workspace/bookmarks";

describe("bookmarkHref", () => {
  it("routes valid ICD-11 keys to entity pages and falls back for malformed keys", () => {
    expect(bookmarkHref("icd_entity", "1456478153")).toBe("/app/icd/entity/1456478153");
    expect(bookmarkHref("icd_entity", "1456478153/unspecified")).toBe("/app/icd/entity/1456478153/unspecified");
    expect(bookmarkHref("icd_entity", "../../evil")).toBe("/app/icd");
  });

  it("routes other bookmark kinds to their sections", () => {
    expect(bookmarkHref("topic", "first-episode-psychosis")).toBe("/app/knowledge/first-episode-psychosis");
    expect(bookmarkHref("note", "123")).toBe("/app/workspace/notes");
    expect(bookmarkHref("drug", "lithium")).toBe("/app/drugs");
  });
});
