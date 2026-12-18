import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

/**
 * Bundles a TypeScript module under apps/web/src (resolving tsconfig `@/*` paths
 * and stubbing Next's `server-only` guard for CLI evaluation scripts) and imports it.
 */
export async function importTsModule(relativeEntryFromWebRoot) {
  const webRoot = process.cwd();
  const entry = path.resolve(webRoot, relativeEntryFromWebRoot);
  const res = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    target: "node22",
    tsconfig: path.resolve(webRoot, "tsconfig.json"),
    plugins: [
      {
        name: "mediq-cli-server-only-noop",
        setup(b) {
          b.onResolve({ filter: /^server-only$/ }, () => ({ path: "server-only", namespace: "noop" }));
          b.onLoad({ filter: /.*/, namespace: "noop" }, () => ({ contents: "export {};", loader: "js" }));
        },
      },
    ],
  });

  const dir = mkdtempSync(path.join(tmpdir(), "mediq-cli-"));
  const outFile = path.join(dir, "bundle.mjs");
  try {
    writeFileSync(outFile, res.outputFiles[0].text, "utf8");
    return await import(pathToFileURL(outFile).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
