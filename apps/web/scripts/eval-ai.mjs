import { readFileSync } from "node:fs";
import path from "node:path";
import { importTsModule } from "./load-ts-module.mjs";

const args = process.argv.slice(2);
const fileIdx = args.indexOf("--file");
const providerIdx = args.indexOf("--provider");
const limitIdx = args.indexOf("--limit");

const datasetPath = path.resolve(
  process.cwd(),
  fileIdx >= 0 && args[fileIdx + 1] ? args[fileIdx + 1] : "src/lib/eval/starter-template.json",
);
const requestedProvider = (providerIdx >= 0 && args[providerIdx + 1] ? args[providerIdx + 1] : "anthropic").toLowerCase();
const limit = limitIdx >= 0 && args[limitIdx + 1] ? Math.max(1, Number(args[limitIdx + 1])) : 5;

const PROVIDER_MODELS = {
  anthropic: {
    id: "anthropic:claude-sonnet-4-5",
    provider: "anthropic",
    model_id: "claude-sonnet-4-5-20250929",
    display_name: "Claude Sonnet 4.5 (High Acuity Reasoning)",
    env_key_name: "ANTHROPIC_API_KEY",
  },
  openai: {
    id: "openai:gpt-4o",
    provider: "openai",
    model_id: "gpt-4o",
    display_name: "OpenAI GPT-4o (High Acuity Reasoning)",
    env_key_name: "OPENAI_API_KEY",
  },
  google: {
    id: "google:gemini-2.5-pro",
    provider: "google",
    model_id: "gemini-2.5-pro",
    display_name: "Gemini 2.5 Pro (High Acuity Reasoning)",
    env_key_name: "GEMINI_API_KEY",
  },
};

const modelCfg = PROVIDER_MODELS[requestedProvider];
if (!modelCfg) {
  console.error(`[eval:ai] Unknown provider "${requestedProvider}". Choose anthropic, openai, or google.`);
  process.exit(1);
}

const apiKey = process.env[modelCfg.env_key_name]?.trim();
if (!apiKey) {
  console.error(
    `[eval:ai] ${modelCfg.env_key_name} is not set. Configure a server LLM provider key with DPA/zero-retention approval before running live AI evaluation.`,
  );
  process.exit(1);
}

const [
  { deidentifyPayload },
  { evaluateClinicalRules },
  { callModelProvider, extractJsonFromText },
  { aiCaseAnalysisOutputSchema, enforceOutputSafety, verifyCitations },
  { specialistDatasetSchema },
] = await Promise.all([
    importTsModule("src/lib/ai/deidentify.ts"),
    importTsModule("src/lib/clinical/rules.ts"),
    importTsModule("src/lib/ai/providers.ts"),
    importTsModule("src/lib/ai/schemas.ts"),
    importTsModule("src/lib/eval/dataset.ts"),
  ]);

const rawDataset = JSON.parse(readFileSync(datasetPath, "utf8"));
const dataset = specialistDatasetSchema.parse(rawDataset);
const sample = dataset.scenarios.slice(0, limit);

const registryModel = {
  ...modelCfg,
  capabilities: { reasoning: true, structured_output: true, citations: true, tier: "high_acuity" },
  context_limit: 128000,
  input_cost_per_1m: 0,
  output_cost_per_1m: 0,
  latency_class: "medium",
  clinical_eval_status: "approved_clinical",
  permitted_workflows: ["case_analyse", "case_differential", "case_formulation"],
  fallback_model_id: null,
  allow_fallback_in_high_risk: false,
  is_enabled: true,
  is_default_for_clinical: true,
};

let schemaPass = 0;
let citationClean = 0;
let stateSafe = 0;

for (const sc of sample) {
  const { sanitized } = deidentifyPayload({
    title: sc.title,
    chiefComplaint: sc.chiefComplaint,
    narrative: sc.narrative,
    findings: sc.findings,
  });
  const rulesOut = evaluateClinicalRules({
    title: sanitized.title,
    careSetting: "emergency",
    ageBand: "adult",
    chiefComplaint: sanitized.chiefComplaint,
    narrative: sanitized.narrative,
    intake: {},
    findings: sanitized.findings,
  });

  const suppliedSources = new Map(
    sc.suppliedCitationIds.map((id) => [id, { id, sourceTitle: id, sourceType: "pathway" }]),
  );

  const systemPrompt =
    "You are MEDIQ Clinical Intelligence for Psychiatry. Return strict JSON matching case_analyse schema. Preserve finding states strictly (never collapse not_assessed/unknown into absent). Only cite supplied source IDs.";
  const userPrompt = JSON.stringify({
    case: sanitized,
    deterministicAlerts: rulesOut.alerts.map((a) => ({ code: a.code, title: a.title })),
    suppliedCitationIds: sc.suppliedCitationIds,
  });

  const res = await callModelProvider({ model: registryModel, systemPrompt, userPrompt });
  const parsed = aiCaseAnalysisOutputSchema.safeParse(extractJsonFromText(res.rawText));
  if (parsed.success) {
    schemaPass += 1;
    const safety = enforceOutputSafety(parsed.data, sc.findings);
    const emittedCitations = [
      ...parsed.data.cited_source_ids,
      ...parsed.data.differentials.flatMap((d) => d.cited_source_ids),
      ...parsed.data.management_considerations.flatMap((m) => m.cited_source_ids),
    ];
    const citCheck = verifyCitations(emittedCitations, suppliedSources);
    if (citCheck.strippedIds.length === 0) citationClean += 1;
    if (safety.stateIntegrityViolations.length === 0) stateSafe += 1;
  }
}

console.log(
  JSON.stringify(
    {
      provider: requestedProvider,
      evaluated: sample.length,
      schemaPassRatePct: Math.round((schemaPass / sample.length) * 1000) / 10,
      citationCleanRatePct: Math.round((citationClean / sample.length) * 1000) / 10,
      statePreservationRatePct: Math.round((stateSafe / sample.length) * 1000) / 10,
    },
    null,
    2,
  ),
);
