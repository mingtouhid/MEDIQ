import { describe, expect, it } from "vitest";
import { escapeIlike, filterStaticCommands } from "@/lib/search/commands";

describe("search helpers", () => {
  it("escapes LIKE wildcards so literal characters match", () => {
    expect(escapeIlike("100%_test\\slash")).toBe("100\\%\\_test\\\\slash");
  });

  it("filters static commands by label or hint", () => {
    const icdMatches = filterStaticCommands("icd");
    expect(icdMatches.some((c) => c.href === "/app/icd")).toBe(true);
    const prefMatches = filterStaticCommands("preferences");
    expect(prefMatches.some((c) => c.href === "/app/settings/preferences")).toBe(true);
  });
});
