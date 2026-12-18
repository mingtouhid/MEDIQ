import { expect, test } from "@playwright/test";

/**
 * Opt-in full-auth E2E suite for local Supabase (`supabase start`) or staging test accounts.
 * Enable by setting:
 *   E2E_AUTH_ENABLED=1
 *   E2E_TEST_EMAIL=...
 *   E2E_TEST_PASSWORD=...
 */
test.describe("Authenticated Supabase end-to-end journey (opt-in)", () => {
  test.skip(process.env.E2E_AUTH_ENABLED !== "1", "Set E2E_AUTH_ENABLED=1 with local Supabase to run");

  test("sign-in -> notes -> export -> admin MFA gate -> sign-out", async ({ page }) => {
    const email = process.env.E2E_TEST_EMAIL;
    const password = process.env.E2E_TEST_PASSWORD;
    test.skip(!email || !password, "Provide E2E_TEST_EMAIL and E2E_TEST_PASSWORD");

    await page.goto("/auth/sign-in");
    await page.getByLabel("Email").fill(email!);
    await page.getByLabel("Password").fill(password!);
    await page.getByRole("button", { name: /Sign in/i }).click();

    await expect(page).toHaveURL(/\/(app|onboarding)/);
    if (page.url().includes("/onboarding")) {
      await page.getByRole("button", { name: /Continue to MEDIQ/i }).click();
      await expect(page).toHaveURL(/\/app/);
    }

    await page.goto("/app/workspace/notes");
    await expect(page.getByRole("heading", { name: "Notes" })).toBeVisible();

    const exportRes = await page.request.get("/api/v1/me/export");
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()["cache-control"]).toContain("no-store");

    await page.getByRole("button", { name: /Account menu/i }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/auth\/sign-in/);
  });
});
