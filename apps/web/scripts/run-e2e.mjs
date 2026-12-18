import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";

const args = process.argv.slice(2);
const skipBuild =
  process.env.PLAYWRIGHT_SKIP_BUILD === "1" ||
  process.env.PLAYWRIGHT_DEV === "1" ||
  Boolean(process.env.PLAYWRIGHT_BASE_URL);

const previewValue = process.env.E2E_AUTH_ENABLED === "1" ? "" : "1";

if (!skipBuild) {
  // Clear prior .next Turbopack cache so toggling NEXT_PUBLIC_MEDIQ_PREVIEW never hits stale CSS loader cache.
  rmSync(".next", { recursive: true, force: true });
  const buildRes = spawnSync("pnpm", ["build"], {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_MEDIQ_PREVIEW: previewValue,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  });
  if (buildRes.status !== 0) {
    process.exit(buildRes.status ?? 1);
  }
}

const pwRes = spawnSync("pnpm", ["exec", "playwright", "test", ...args], {
  stdio: "inherit",
  env: {
    ...process.env,
    PLAYWRIGHT_SKIP_BUILD: "1",
    NEXT_PUBLIC_MEDIQ_PREVIEW: previewValue,
    NEXT_TELEMETRY_DISABLED: "1",
  },
});

process.exit(pwRes.status ?? 1);
