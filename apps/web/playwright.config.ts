import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${port}`;
const useExternalServer = Boolean(process.env.PLAYWRIGHT_BASE_URL);
const useDevServer = process.env.PLAYWRIGHT_DEV === "1";
const skipBuild = process.env.PLAYWRIGHT_SKIP_BUILD === "1";
const previewValue = process.env.E2E_AUTH_ENABLED === "1" ? "" : "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: useExternalServer
    ? undefined
    : {
        command: useDevServer
          ? `pnpm exec next dev --port ${port} --hostname localhost`
          : `${skipBuild ? "" : "pnpm build && "}pnpm exec next start --port ${port} --hostname localhost`,
        url: `${baseURL}/api/v1/health`,
        timeout: 180_000,
        reuseExistingServer: !process.env.CI,
        env: {
          ...process.env,
          NEXT_PUBLIC_MEDIQ_PREVIEW: previewValue,
          NEXT_TELEMETRY_DISABLED: "1",
        },
      },
});
