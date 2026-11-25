import { describe, expect, it } from "vitest";
import { primaryNav, mobilePrimaryKeys, isActive } from "@/config/navigation";

describe("navigation", () => {
  it("has the eight primary sections from the brief plus Home", () => {
    expect(primaryNav.map((n) => n.key)).toEqual(["home", "clinical", "learn", "knowledge", "icd", "drugs", "tools", "research", "workspace"]);
  });

  it("keeps the phone bottom bar to four destinations plus More", () => {
    expect(mobilePrimaryKeys).toHaveLength(4);
  });

  it("matches active sections by path segment, not prefix text", () => {
    expect(isActive("/app", "/app")).toBe(true);
    expect(isActive("/app/clinical", "/app")).toBe(false);
    expect(isActive("/app/clinical/cases/1", "/app/clinical")).toBe(true);
    expect(isActive("/app/clinicalx", "/app/clinical")).toBe(false);
  });
});
