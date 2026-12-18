import { expect, test } from "@playwright/test";

const SAMPLE_ROUTES = ["/", "/app", "/app/clinical", "/app/tools/calculators", "/app/icd"] as const;
const RUNS_PER_ROUTE = 4;
const P75_BUDGET_MS = 2500;

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

test("core UI navigation & load latency p75 stays under 2.5s budget", async ({ page }) => {
  const loadDurationsMs: number[] = [];

  // Warm the route cache and let service worker registration settle before sampling p75 steady-state navigation
  await page.goto("/app", { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    if ("serviceWorker" in navigator) {
      await navigator.serviceWorker.ready.catch(() => {});
    }
  });

  for (let i = 0; i < RUNS_PER_ROUTE; i++) {
    for (const route of SAMPLE_ROUTES) {
      const started = performance.now();
      await page.goto(route, { waitUntil: "load" });
      const wallMs = performance.now() - started;

      const navTimingMs = await page.evaluate(() => {
        const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (!entry || entry.loadEventEnd <= 0) return null;
        return entry.loadEventEnd - entry.startTime;
      });

      loadDurationsMs.push(navTimingMs ?? wallMs);
    }
  }

  const p50 = Math.round(percentile(loadDurationsMs, 50));
  const p75 = Math.round(percentile(loadDurationsMs, 75));
  console.log(`[perf] samples=${loadDurationsMs.length} p50=${p50}ms p75=${p75}ms budget=${P75_BUDGET_MS}ms`);

  expect(p75).toBeLessThan(P75_BUDGET_MS);
});
