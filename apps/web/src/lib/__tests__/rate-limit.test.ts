import { describe, expect, it, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  checkRateLimit,
  enforceApiRateLimit,
  extractClientIp,
  resetRateLimitStore,
} from "@/lib/security/rate-limit";

describe("Sliding-window API rate limiter", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("allows calls within the configured sliding window and blocks once exceeded", () => {
    const cfg = { bucket: "test_ai", limit: 3, windowMs: 60_000 };
    const t0 = 1_700_000_000_000;

    expect(checkRateLimit("user:a", cfg, t0)).toMatchObject({ allowed: true, remaining: 2 });
    expect(checkRateLimit("user:a", cfg, t0 + 10_000)).toMatchObject({ allowed: true, remaining: 1 });
    expect(checkRateLimit("user:a", cfg, t0 + 20_000)).toMatchObject({ allowed: true, remaining: 0 });

    const blocked = checkRateLimit("user:a", cfg, t0 + 25_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(35);

    // Distinct subject stays unaffected
    expect(checkRateLimit("user:b", cfg, t0 + 25_000)).toMatchObject({ allowed: true, remaining: 2 });

    // Once oldest entry exits the 60s window, request succeeds cleanly again
    expect(checkRateLimit("user:a", cfg, t0 + 60_001)).toMatchObject({ allowed: true, remaining: 0 });
  });

  it("returns RFC-compliant 429 API envelope with Retry-After and X-RateLimit headers", async () => {
    const req = new NextRequest("http://localhost:3000/api/v1/search?q=mania", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(extractClientIp(req)).toBe("203.0.113.10");

    const cfg = { bucket: "search", limit: 2, windowMs: 30_000 };
    expect(enforceApiRateLimit(req, cfg, "u-1").ok).toBe(true);
    expect(enforceApiRateLimit(req, cfg, "u-1").ok).toBe(true);

    const limited = enforceApiRateLimit(req, cfg, "u-1");
    expect(limited.ok).toBe(false);
    if (!limited.ok) {
      expect(limited.response.status).toBe(429);
      expect(limited.response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(limited.response.headers.get("X-RateLimit-Limit")).toBe("2");
      expect(limited.response.headers.get("X-RateLimit-Remaining")).toBe("0");
      expect(Number(limited.response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
      const json = await limited.response.json();
      expect(json.success).toBe(false);
      expect(json.error.code).toBe("rate_limited");
    }
  });
});
