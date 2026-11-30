import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

describe("Phase 5 Security & Cache-Control Header Policy", () => {
  it("applies hardened security headers globally and no-store on all private routes", async () => {
    const entries = await nextConfig.headers?.();
    expect(entries).toBeDefined();

    const globalEntry = entries!.find((e) => e.source === "/:path*");
    expect(globalEntry).toBeDefined();

    const globalHeaders = new Map(globalEntry!.headers.map((h) => [h.key, h.value]));
    expect(globalHeaders.get("X-Frame-Options")).toBe("DENY");
    expect(globalHeaders.get("X-Content-Type-Options")).toBe("nosniff");
    expect(globalHeaders.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(globalHeaders.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(globalHeaders.get("X-DNS-Prefetch-Control")).toBe("off");

    const csp = globalHeaders.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("worker-src 'self'");
    expect(csp).not.toContain("upgrade-insecure-requests");

    for (const privatePattern of [
      "/app/:path*",
      "/admin/:path*",
      "/onboarding/:path*",
      "/auth/:path*",
      "/api/:path*",
    ]) {
      const rule = entries!.find((e) => e.source === privatePattern);
      expect(rule, `Missing Cache-Control rule for ${privatePattern}`).toBeDefined();
      expect(rule!.headers).toContainEqual({ key: "Cache-Control", value: "private, no-store" });
    }
  });
});
