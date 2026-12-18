import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile-390", width: 390, height: 844 },
  { name: "tablet-820", width: 820, height: 1180 },
  { name: "laptop-1366", width: 1366, height: 768 },
  { name: "desktop-1920", width: 1920, height: 1080 },
] as const;

const THEMES = ["light", "dark"] as const;

const ROUTES = [
  "/",
  "/privacy",
  "/offline",
  "/auth/sign-in",
  "/auth/sign-up",
  "/app",
  "/app/clinical",
  "/app/clinical/new",
  "/app/clinical/pathways",
  "/app/icd",
  "/app/icd/coding-tool",
  "/app/knowledge",
  "/app/tools",
  "/app/tools/calculators",
  "/app/tools/mse",
  "/app/tools/safety-plan",
  "/app/drugs",
  "/app/learn",
  "/app/workspace/notes",
  "/app/workspace/bookmarks",
  "/app/settings/profile",
] as const;

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`axe & responsive layout clean at ${vp.name} (${theme})`, async ({ browser }) => {
      test.slow();
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        colorScheme: theme,
      });
      await context.addInitScript((t) => {
        window.localStorage.setItem("theme", t);
      }, theme);

      const page = await context.newPage();

      try {
        for (const route of ROUTES) {
          const response = await page.goto(route, { waitUntil: "domcontentloaded" });
          expect(response?.status(), `Unexpected status for ${route}`).toBeLessThan(400);

          await expect(page.locator("html")).toHaveAttribute(
            "class",
            theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b).*$/,
          );

          const overflow = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          }));
          expect(
            overflow.scrollWidth,
            `Horizontal overflow on ${route} at ${vp.width}px (${theme})`,
          ).toBeLessThanOrEqual(overflow.innerWidth);

          const results = await new AxeBuilder({ page }).analyze();
          const severe = results.violations.filter(
            (v) => v.impact === "serious" || v.impact === "critical",
          );
          expect(
            severe,
            `Axe violations on ${route} at ${vp.width}px (${theme}): ${JSON.stringify(
              severe.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.html) })),
              null,
              2,
            )}`,
          ).toEqual([]);

          if (route === "/app") {
            const bottomMore = page.getByRole("button", { name: "More" });
            const desktopSidebarLink = page.locator("aside.xl\\:flex");
            const tabletRail = page.locator("aside.md\\:flex.xl\\:hidden");

            if (vp.width < 768) {
              await expect(bottomMore).toBeVisible();
              await expect(desktopSidebarLink).toBeHidden();
              await expect(tabletRail).toBeHidden();
            } else if (vp.width < 1280) {
              await expect(tabletRail).toBeVisible();
              await expect(bottomMore).toBeHidden();
              await expect(desktopSidebarLink).toBeHidden();
            } else {
              await expect(desktopSidebarLink).toBeVisible();
              await expect(tabletRail).toBeHidden();
              await expect(bottomMore).toBeHidden();
            }
          }
        }
      } finally {
        await context.close();
      }
    });
  }
}
