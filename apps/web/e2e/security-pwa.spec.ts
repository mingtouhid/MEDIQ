import { expect, test } from "@playwright/test";

test.describe("Security headers, admin gate, sign-out hygiene & PWA offline safety", () => {
  test("hardened security and no-store headers apply on private and API routes", async ({ request }) => {
    for (const path of ["/app", "/auth/sign-in", "/api/v1/health"]) {
      const res = await request.get(path);
      expect(res.status(), `Expected 200 on ${path}`).toBe(200);
      const headers = res.headers();

      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
      expect(headers["x-dns-prefetch-control"]).toBe("off");
      expect(headers["content-security-policy"]).toContain("default-src 'self'");
      expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(headers["cache-control"]).toContain("no-store");
    }
  });

  test("admin area is server-gated (404) without authenticated MFA session", async ({ request }) => {
    for (const path of ["/admin", "/admin/eval", "/admin/ai"]) {
      const res = await request.get(path);
      expect(res.status(), `Admin path ${path} must return 404 in preview`).toBe(404);
    }
  });

  test("POST /auth/sign-out redirects and clears browser cache/storage", async ({ request }) => {
    const res = await request.post("/auth/sign-out", { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers()["location"]).toMatch(/\/auth\/sign-in$/);
    expect(res.headers()["clear-site-data"]).toBe('"cache", "storage"');
  });

  test("service worker precaches /offline and keeps /app NetworkOnly when offline", async ({ browser }) => {
    test.skip(process.env.PLAYWRIGHT_DEV === "1", "Service worker is built only in production mode");
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await page.goto("/", { waitUntil: "networkidle" });

      // Wait until Serwist service worker is activated and controls the page
      const swReady = await page.evaluate(async () => {
        if (!("serviceWorker" in navigator)) return false;
        const reg = await navigator.serviceWorker.ready;
        return Boolean(reg.active?.scriptURL.endsWith("/sw.js"));
      });
      expect(swReady).toBe(true);

      // Reload once so the active service worker controls navigations
      await page.reload({ waitUntil: "networkidle" });
      await expect
        .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
        .toBe(true);

      // Verify /app is NetworkOnly and serves /offline fallback when offline
      await context.setOffline(true);
      await page.goto("/app", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
      await expect(
        page.getByText(/MEDIQ keeps your cases and notes on the server/i),
      ).toBeVisible();

      await context.setOffline(false);
    } finally {
      await context.close();
    }
  });
});
