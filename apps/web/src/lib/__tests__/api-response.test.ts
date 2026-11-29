import { describe, expect, it } from "vitest";
import { apiError, apiOk } from "@/lib/api/response";

describe("api/v1 response envelope", () => {
  it("wraps success responses with v1 metadata and no-store cache header", async () => {
    const res = apiOk({ hits: [1, 2] });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data).toEqual({ hits: [1, 2] });
    expect(body.error).toBeNull();
    expect(body.metadata.version).toBe("v1");
    expect(typeof body.metadata.requestId).toBe("string");
    expect(typeof body.metadata.timestamp).toBe("string");
  });

  it("wraps error responses with structured code and message", async () => {
    const res = apiError("validation_error", "Query too short.", 400, [{ path: "q" }]);
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.data).toBeNull();
    expect(body.error).toEqual({
      code: "validation_error",
      message: "Query too short.",
      details: [{ path: "q" }],
    });
  });
});
