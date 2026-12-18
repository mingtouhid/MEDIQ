import { readFileSync } from "node:fs";
import path from "node:path";
import { importTsModule } from "./load-ts-module.mjs";

const args = process.argv.slice(2);
const strict450 = args.includes("--strict-450");
const fileFlagIdx = args.indexOf("--file");
const rawPath =
  fileFlagIdx >= 0 && args[fileFlagIdx + 1]
    ? args[fileFlagIdx + 1]
    : args.find((a) => !a.startsWith("--")) ?? "src/lib/eval/starter-template.json";

const resolvedPath = path.resolve(process.cwd(), rawPath);
const datasetJson = JSON.parse(readFileSync(resolvedPath, "utf8"));

const { evaluateSpecialistDataset } = await importTsModule("src/lib/eval/dataset.ts");
const report = evaluateSpecialistDataset(datasetJson, { requireFull450Quota: strict450 });

console.log(JSON.stringify(report, null, 2));

if (!report.passedReleaseGates) {
  console.error(
    `[eval:dataset] Gate failed (${report.failures.length} failure(s), full450=${report.isFull450CohortReady}).`,
  );
  process.exit(1);
}
