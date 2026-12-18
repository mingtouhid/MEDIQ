import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockGetViewer = vi.fn();
const mockCreateClient = vi.fn();

vi.mock("@/lib/auth", () => ({
  getViewer: mockGetViewer,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mockCreateClient,
}));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: false,
  publicEnv: {},
}));

describe("/api/v1 route contracts (preview & validation boundaries)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetViewer.mockResolvedValue({ mode: "preview" });
    mockCreateClient.mockResolvedValue(null);
  });

  it("GET /api/v1/health returns public status and no-store header", async () => {
    const { GET } = await import("@/app/api/v1/health/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.database).toBe("preview");
    expect(json.icd).toHaveProperty("release");
  });

  it("GET /api/v1/icd/releases returns supported WHO releases cleanly in preview mode", async () => {
    const { GET } = await import("@/app/api/v1/icd/releases/route");
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.releases.map((r: { releaseId: string }) => r.releaseId)).toContain("2026-01");
  });

  it("GET /api/v1/search rejects queries shorter than 2 chars with 400 validation_error", async () => {
    const { GET } = await import("@/app/api/v1/search/route");
    const req = new NextRequest("http://localhost:3000/api/v1/search?q=a");
    const res = await GET(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.error.code).toBe("validation_error");
  });

  it("GET /api/v1/search?scope=local returns local matches without waiting on WHO ICD-11", async () => {
    const { GET } = await import("@/app/api/v1/search/route");
    const req = new NextRequest("http://localhost:3000/api/v1/search?q=calculators&scope=local");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.icdAvailable).toBe(true);
    expect(json.data.results.some((item: { source: string }) => item.source === "section")).toBe(true);
    expect(json.data.results.some((item: { source: string }) => item.source === "icd11")).toBe(false);
  });

  it("GET /api/v1/me/export returns 503 preview_mode when Supabase is absent and 401 when unauthenticated", async () => {
    const { GET } = await import("@/app/api/v1/me/export/route");
    const req = new NextRequest("http://localhost:3000/api/v1/me/export");

    const previewRes = await GET(req);
    expect(previewRes.status).toBe(503);
    expect((await previewRes.json()).error.code).toBe("preview_mode");

    mockCreateClient.mockResolvedValue({
      auth: { getClaims: vi.fn().mockResolvedValue({ data: { claims: null } }) },
    });
    const unauthRes = await GET(req);
    expect(unauthRes.status).toBe(401);
    expect((await unauthRes.json()).error.code).toBe("unauthenticated");
  });

  it("POST /api/v1/tools/calculators/[slug] requires signed-in viewer and rejects bad JSON or unknown slug", async () => {
    const { POST } = await import("@/app/api/v1/tools/calculators/[slug]/route");

    const unauthRes = await POST(
      new NextRequest("http://localhost:3000/api/v1/tools/calculators/qtc", {
        method: "POST",
        body: JSON.stringify({ qtMs: 420, heartRateBpm: 80, sex: "female" }),
      }),
      { params: Promise.resolve({ slug: "qtc" }) },
    );
    expect(unauthRes.status).toBe(401);

    mockGetViewer.mockResolvedValue({
      mode: "signed-in",
      id: "user-1",
      email: "dr@example.com",
      displayName: "Dr Test",
      roles: ["resident"],
      onboarded: true,
      aal: "aal1",
    });

    const badJsonRes = await POST(
      new NextRequest("http://localhost:3000/api/v1/tools/calculators/qtc", {
        method: "POST",
        body: "{not-json",
      }),
      { params: Promise.resolve({ slug: "qtc" }) },
    );
    expect(badJsonRes.status).toBe(400);
    expect((await badJsonRes.json()).error.code).toBe("validation_error");

    const unknownSlugRes = await POST(
      new NextRequest("http://localhost:3000/api/v1/tools/calculators/unknown-calc", {
        method: "POST",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ slug: "unknown-calc" }) },
    );
    expect(unknownSlugRes.status).toBe(404);
    expect((await unknownSlugRes.json()).error.code).toBe("not_found");

    const validRes = await POST(
      new NextRequest("http://localhost:3000/api/v1/tools/calculators/bmi", {
        method: "POST",
        body: JSON.stringify({ weightKg: 65, heightCm: 170 }),
      }),
      { params: Promise.resolve({ slug: "bmi" }) },
    );
    expect(validRes.status).toBe(200);
    const validJson = await validRes.json();
    expect(validJson.success).toBe(true);
    expect(validJson.data.valueLabel).toContain("kg/m");
  });

  it("POST /api/v1/tools/scales/[slug]/score enforces auth and validates payloads", async () => {
    const { POST } = await import("@/app/api/v1/tools/scales/[slug]/score/route");

    const unauthRes = await POST(
      new NextRequest("http://localhost:3000/api/v1/tools/scales/ciwa-ar/score", {
        method: "POST",
        body: JSON.stringify({ responses: {} }),
      }),
      { params: Promise.resolve({ slug: "ciwa-ar" }) },
    );
    expect(unauthRes.status).toBe(401);

    mockGetViewer.mockResolvedValue({
      mode: "signed-in",
      id: "user-1",
      email: "dr@example.com",
      displayName: "Dr Test",
      roles: ["resident"],
      onboarded: true,
      aal: "aal1",
    });
    mockCreateClient.mockResolvedValue({});

    const missingExtRes = await POST(
      new NextRequest("http://localhost:3000/api/v1/tools/scales/panss/score", {
        method: "POST",
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ slug: "panss" }) },
    );
    expect(missingExtRes.status).toBe(400);
    expect((await missingExtRes.json()).error.code).toBe("validation_error");

    const unknownScaleRes = await POST(
      new NextRequest("http://localhost:3000/api/v1/tools/scales/nonexistent/score", {
        method: "POST",
        body: JSON.stringify({ responses: {} }),
      }),
      { params: Promise.resolve({ slug: "nonexistent" }) },
    );
    expect(unknownScaleRes.status).toBe(404);
    expect((await unknownScaleRes.json()).error.code).toBe("not_found");
  });
});
