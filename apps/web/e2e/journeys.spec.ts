import { expect, test } from "@playwright/test";

test.describe("Core user journeys, keyboard navigation, calculators & API envelopes", () => {
  test("skip-to-content, Ctrl+K command bar, and theme switcher work cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/app", { waitUntil: "networkidle" });

    // Skip link receives keyboard focus first
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();

    // Open Command Bar via keyboard shortcut, filter static sections, and navigate
    await page.keyboard.press("Control+k");
    const searchDialog = page.getByRole("dialog", { name: "Search" });
    await expect(searchDialog).toBeVisible();

    const searchInput = searchDialog.getByRole("combobox");
    await searchInput.fill("medical calculators");
    await expect(searchDialog.getByRole("option", { name: /Psychiatric medical calculators/i })).toBeVisible();

    await searchInput.press("Enter");
    await expect(page).toHaveURL(/\/app\/tools\/calculators$/);
    await expect(page.getByRole("heading", { name: "Psychiatric medical calculators" })).toBeVisible();

    // Reopen Command Bar and verify Escape restores dialog closure cleanly
    await page.keyboard.press("Control+k");
    await expect(searchDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(searchDialog).toBeHidden();

    // Toggle theme via Account menu
    await page.getByRole("button", { name: /Account menu/i }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await page.getByRole("menuitemradio", { name: "Light" }).click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  });

  test("mobile More sheet opens and navigates to Settings", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/app", { waitUntil: "networkidle" });

    await page.getByRole("button", { name: "More" }).click();
    const sheet = page.getByRole("dialog", { name: "More sections" });
    await expect(sheet).toBeVisible();

    await sheet.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/app\/settings\/profile$/);
  });

  test("deterministic medical calculators compute QTc and BMI interactively", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/app/tools/calculators", { waitUntil: "networkidle" });

    await page.getByRole("button", { name: "Calculate deterministically" }).click();
    await expect(page.getByText("ECG / QTc result")).toBeVisible();
    await expect(page.getByText(/^Fridericia \d+ ms/)).toBeVisible();

    await page.getByRole("tab", { name: /BMI/i }).click();
    await page.getByRole("button", { name: "Calculate deterministically" }).click();
    await expect(page.getByText("BMI (WHO & South Asian) result")).toBeVisible();
    await expect(page.getByText(/kg\/m/i)).toBeVisible();
  });

  test("public and preview-mode /api/v1 endpoints enforce contracts without 500s", async ({ request }) => {
    const healthRes = await request.get("/api/v1/health");
    expect(healthRes.status()).toBe(200);
    expect(healthRes.headers()["cache-control"]).toContain("no-store");
    const healthJson = await healthRes.json();
    expect(healthJson).toMatchObject({ status: "ok", database: "preview" });

    const releasesRes = await request.get("/api/v1/icd/releases");
    expect(releasesRes.status()).toBe(200);
    const releasesJson = await releasesRes.json();
    expect(releasesJson.success).toBe(true);
    expect(releasesJson.data.releases.length).toBeGreaterThanOrEqual(1);

    const shortSearchRes = await request.get("/api/v1/search?q=a");
    expect(shortSearchRes.status()).toBe(400);
    const shortSearchJson = await shortSearchRes.json();
    expect(shortSearchJson.success).toBe(false);
    expect(shortSearchJson.error.code).toBe("validation_error");

    const calcApiRes = await request.post("/api/v1/tools/calculators/qtc", {
      data: { qtMs: 420, heartRateBpm: 80, sex: "female" },
    });
    expect(calcApiRes.status()).toBe(401);
    expect((await calcApiRes.json()).error.code).toBe("unauthenticated");

    const scaleApiRes = await request.post("/api/v1/tools/scales/ciwa-ar/score", {
      data: { responses: {} },
    });
    expect(scaleApiRes.status()).toBe(401);
    expect((await scaleApiRes.json()).error.code).toBe("unauthenticated");

    const exportApiRes = await request.get("/api/v1/me/export");
    expect(exportApiRes.status()).toBe(503);
    expect((await exportApiRes.json()).error.code).toBe("preview_mode");
  });
});
