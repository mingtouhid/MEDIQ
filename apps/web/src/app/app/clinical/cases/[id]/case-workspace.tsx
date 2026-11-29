"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  BookOpen,
  Cpu,
  FileText,
  FlaskConical,
  GitBranch,
  HelpCircle,
  ListTree,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { FindingStateChip } from "@/components/ui/finding-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import type { RuleEngineOutput } from "@/lib/clinical/rules";
import {
  DOC_TYPES,
  FINDING_DOMAINS,
  PROVENANCE_TO_CHIP,
  type CaseFindingState,
  type FindingProvenance,
} from "@/lib/clinical/shared";
import type { RegistryModelRow } from "@/lib/ai/schemas";
import {
  addDifferentialAction,
  addFindingAction,
  addInvestigationAction,
  createLinkedCodingSessionAction,
  deleteCaseAction,
  deleteFindingFormAction,
  runCaseGatewayAction,
  saveDocumentAction,
  submitAiFeedbackAction,
  updateDifferentialStatusFormAction,
  updateFindingStateFormAction,
  updateInvestigationStatusFormAction,
  updatePlanDecisionFormAction,
  type CaseActionResult,
} from "./actions";

export type CaseRow = {
  id: string;
  title: string;
  care_setting: string;
  age_band: string;
  sex_at_birth: string;
  chief_complaint: string;
  narrative: string;
  problem_representation: string | null;
  formulation_summary: {
    predisposing?: string;
    precipitating?: string;
    perpetuating?: string;
    protective?: string;
    uncertainty_notes?: string;
  } | null;
  follow_up_questions: string[] | null;
  icd_suggestions: Array<{ key?: string | null; code?: string | null; title: string }> | null;
  redaction_count: number;
  status: string;
  last_analysed_at: string | null;
};

export type FindingRow = {
  id: string;
  domain: string;
  label: string;
  state: CaseFindingState;
  provenance: FindingProvenance;
  evidence_excerpt: string | null;
  clinician_confirmed: boolean;
};

export type DifferentialRow = {
  id: string;
  category: "likely" | "plausible" | "dangerous";
  diagnosis_name: string;
  icd_code: string | null;
  icd_entity_key: string | null;
  urgency: "emergency" | "urgent" | "routine";
  supporting_findings: string[];
  contradictory_findings: string[];
  missing_information: string[];
  distinguishing_features: string[];
  recommended_investigations: string[];
  classification_requirements: string | null;
  references_meta: Array<{ sourceTitle: string; sourceUri?: string }>;
  provenance: FindingProvenance;
  clinician_status: "unreviewed" | "considering" | "prioritised" | "deprioritised" | "ruled_out";
};

export type InvestigationRow = {
  id: string;
  name: string;
  category: string;
  rationale: string;
  urgency: string;
  result_summary: string | null;
  status: string;
  provenance: FindingProvenance;
};

export type PlanRow = {
  id: string;
  category: string;
  title: string;
  consideration_text: string;
  precautions: string | null;
  monitoring_items: string[];
  provenance: FindingProvenance;
  clinician_decision: string;
};

export type DocumentRow = {
  id: string;
  doc_type: string;
  title: string;
  content_markdown: string;
  status: "draft" | "clinician_accepted" | "archived";
  version: number;
  provenance: FindingProvenance;
  accepted_at: string | null;
  created_at: string;
};

export type AiRunRow = {
  id: string;
  workflow: string;
  risk_level: string;
  model_registry_id: string | null;
  status: string;
  redactions_applied: number;
  verified_citations: number;
  stripped_citations: number;
  created_at: string;
};

export function CaseSolverWorkspace(props: {
  caseData: CaseRow;
  findings: FindingRow[];
  differentials: DifferentialRow[];
  investigations: InvestigationRow[];
  plans: PlanRow[];
  documents: DocumentRow[];
  rules: RuleEngineOutput;
  models: Pick<RegistryModelRow, "id" | "display_name" | "clinical_eval_status" | "is_default_for_clinical">[];
  recentRuns: AiRunRow[];
  codingSessions: Array<{ id: string; release_id: string; title: string }>;
  ragChunks: Array<{ id: string; source_title: string; publisher: string; licence: string; chunk_text: string }>;
}) {
  const [gwState, gwAction, gwPending] = useActionState<CaseActionResult, FormData>(runCaseGatewayAction, {});
  const [findingState, findingAction, findingPending] = useActionState<CaseActionResult, FormData>(addFindingAction, {});
  const [diffState, diffAction, diffPending] = useActionState<CaseActionResult, FormData>(addDifferentialAction, {});
  const [invState, invAction, invPending] = useActionState<CaseActionResult, FormData>(addInvestigationAction, {});
  const [icdState, icdAction, icdPending] = useActionState<CaseActionResult, FormData>(createLinkedCodingSessionAction, {});
  const [fbState, fbAction, fbPending] = useActionState<CaseActionResult, FormData>(submitAiFeedbackAction, {});

  const [selectedModel, setSelectedModel] = useState(
    props.models.find((m) => m.is_default_for_clinical)?.id ?? props.models[0]?.id ?? "",
  );
  const [selectedDocType, setSelectedDocType] = useState<string>("admission_assessment");

  const activeRagChunks = gwState.gateway?.rag.chunks ?? props.ragChunks;
  const activeIcdSuggestions =
    gwState.gateway?.rag.icdHits.map((h) => ({ key: h.key, code: h.code, title: h.title })) ??
    props.caseData.icd_suggestions ??
    [];

  const groupedDiffs: Record<"dangerous" | "likely" | "plausible", DifferentialRow[]> = {
    dangerous: props.differentials.filter((d) => d.category === "dangerous"),
    likely: props.differentials.filter((d) => d.category === "likely"),
    plausible: props.differentials.filter((d) => d.category === "plausible"),
  };

  return (
    <div className="space-y-6">
      {/* Orchestration Toolbar + Status */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-accent uppercase">
              {props.caseData.care_setting.replace("_", " ")} · {props.caseData.age_band.replace("_", " ")} ·{" "}
              {props.caseData.sex_at_birth}
            </p>
            <h2 className="mt-1 text-lg font-semibold">{props.caseData.title}</h2>
            {props.caseData.chief_complaint && (
              <p className="mt-1 text-sm text-muted">Presenting complaint: {props.caseData.chief_complaint}</p>
            )}
          </div>
          <form action={deleteCaseAction}>
            <input type="hidden" name="caseId" value={props.caseData.id} />
            <Button type="submit" variant="ghost" className="text-danger">
              <Trash2 aria-hidden className="size-4" />
              Delete case
            </Button>
          </form>
        </div>

        <div className="mt-4 border-t border-border pt-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="gw-model" className="mb-1 block text-xs font-medium text-muted">
                Clinical reasoning model (no silent downgrade on high-risk cases)
              </label>
              <select
                id="gw-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className={inputClass}
              >
                {props.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.display_name} ({m.clinical_eval_status})
                  </option>
                ))}
              </select>
            </div>

            {(
              [
                { workflow: "case_analyse", label: "Run full case analysis" },
                { workflow: "case_differential", label: "Refresh differential" },
                { workflow: "case_formulation", label: "Generate formulation" },
              ] as const
            ).map((btn) => (
              <form key={btn.workflow} action={gwAction}>
                <input type="hidden" name="caseId" value={props.caseData.id} />
                <input type="hidden" name="workflow" value={btn.workflow} />
                <input type="hidden" name="preferredModelId" value={selectedModel} />
                <Button type="submit" variant={btn.workflow === "case_analyse" ? "primary" : "secondary"} disabled={gwPending}>
                  <Sparkles aria-hidden className="size-4" />
                  {gwPending ? "Running…" : btn.label}
                </Button>
              </form>
            ))}
          </div>

          {gwState.error && (
            <p role="alert" className="mt-3 rounded-lg bg-[var(--st-contradictory-bg)] px-3 py-2 text-xs text-[var(--st-contradictory)]">
              {gwState.error}
            </p>
          )}
          {gwState.ok && (
            <div role="status" className="mt-3 rounded-xl border border-border bg-surface-2 px-3.5 py-2.5 text-xs">
              <p className="font-medium text-text">{gwState.ok}</p>
              {gwState.gateway && (
                <p className="mt-1 text-muted">
                  Risk tier: <span className="font-medium capitalize">{gwState.gateway.riskLevel}</span> ·
                  Redactions applied: {gwState.gateway.redactionsApplied} ·
                  RAG chunks: {gwState.gateway.rag.chunksCount} ·
                  Verified citations: {gwState.gateway.verifiedCitations.length}
                  {gwState.gateway.strippedCitationsCount > 0 ? ` · Unverified refs stripped: ${gwState.gateway.strippedCitationsCount}` : ""}
                </p>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Layer 1 Deterministic Red-Flag Safety Alerts */}
      {props.rules.alerts.length > 0 && (
        <Card className="border-[var(--st-contradictory)]/40 bg-[var(--st-contradictory-bg)]/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert aria-hidden className="size-5 text-[var(--st-contradictory)]" />
              <h2 className="text-base font-semibold">Deterministic clinical safety alerts</h2>
            </div>
            <FindingStateChip state="retrieved_source" />
          </div>
          <p className="mt-1 text-xs text-muted">
            Triggered deterministically by rule checks on recorded positive findings — verify urgently at the bedside.
          </p>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {props.rules.alerts.map((a) => (
              <li key={a.code} className="rounded-xl border border-border bg-surface p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{a.title}</span>
                  <span className="rounded-full bg-[var(--st-contradictory-bg)] px-2 py-0.5 text-[11px] font-medium uppercase text-[var(--st-contradictory)]">
                    {a.severity}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted">{a.rationale}</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
                  {a.immediateChecks.map((chk) => (
                    <li key={chk}>{chk}</li>
                  ))}
                </ul>
                <p className="mt-2 text-xs">
                  Pathway:{" "}
                  <Link href={`/app/clinical/pathways/${a.pathwaySlug}`} className="font-medium text-accent-strong hover:underline">
                    {a.pathwayTitle}
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* Main Reasoning Column */}
        <div className="space-y-6">
          {/* Missing Information & Contradictions */}
          {(props.rules.missingAssessments.length > 0 || props.rules.contradictions.length > 0) && (
            <Card>
              <div className="flex items-center gap-2">
                <HelpCircle aria-hidden className="size-5 text-warning" />
                <h2 className="text-base font-semibold">Missing assessments &amp; contradictions to clarify</h2>
              </div>
              <p className="mt-1 text-xs text-muted">
                Unassessed items are never assumed negative. Clarify these high-value gaps on follow-up history or examination.
              </p>
              <ul className="mt-3 space-y-2">
                {props.rules.missingAssessments.map((m, idx) => (
                  <li key={`${m.domain}-${idx}`} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border p-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{m.prompt}</p>
                      <p className="mt-0.5 text-xs text-muted">{m.reason}</p>
                    </div>
                    <FindingStateChip state={m.state} />
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Problem Representation & Formulation */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Problem representation &amp; biopsychosocial formulation</h2>
              <FindingStateChip state={props.caseData.last_analysed_at ? "ai_interpretation" : "clinician_confirmed"} />
            </div>
            <p className="mt-2 text-sm whitespace-pre-line">
              {props.caseData.problem_representation || props.rules.deterministicProblemRepresentation}
            </p>
            {props.caseData.formulation_summary && Object.values(props.caseData.formulation_summary).some(Boolean) && (
              <dl className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                {[
                  ["Predisposing factors", props.caseData.formulation_summary.predisposing],
                  ["Precipitating triggers", props.caseData.formulation_summary.precipitating],
                  ["Perpetuating factors", props.caseData.formulation_summary.perpetuating],
                  ["Protective factors", props.caseData.formulation_summary.protective],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-xl bg-surface-2 p-3 text-xs">
                    <dt className="font-semibold text-muted uppercase">{label}</dt>
                    <dd className="mt-1 text-sm">{value || "Unknown / not assessed"}</dd>
                  </div>
                ))}
                {props.caseData.formulation_summary.uncertainty_notes && (
                  <div className="rounded-xl border border-border p-3 text-xs sm:col-span-2">
                    <dt className="font-semibold text-muted uppercase">Uncertainty &amp; diagnostic caveats</dt>
                    <dd className="mt-1 text-sm">{props.caseData.formulation_summary.uncertainty_notes}</dd>
                  </div>
                )}
              </dl>
            )}
          </Card>

          {/* Finding States Matrix */}
          <Card>
            <h2 className="text-base font-semibold">Recorded clinical findings &amp; provenance ({props.findings.length})</h2>
            <p className="mt-1 text-xs text-muted">
              Update any finding&apos;s assessed state or confirm extracted findings cleanly.
            </p>

            <ul className="mt-4 divide-y divide-border">
              {props.findings.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <FindingStateChip state={f.state} />
                      <FindingStateChip state={PROVENANCE_TO_CHIP[f.provenance] ?? "clinician_confirmed"} />
                      <span className="text-[11px] text-muted uppercase">{f.domain.replace("_", " ")}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium">{f.label}</p>
                    {f.evidence_excerpt && <p className="mt-0.5 text-xs text-muted">{f.evidence_excerpt}</p>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <form action={updateFindingStateFormAction} className="flex items-center gap-1.5">
                      <input type="hidden" name="caseId" value={props.caseData.id} />
                      <input type="hidden" name="findingId" value={f.id} />
                      <select
                        name="state"
                        defaultValue={f.state}
                        aria-label={`State for ${f.label}`}
                        className="h-10 rounded-lg border border-border bg-surface px-2 text-xs"
                      >
                        <option value="present">Present</option>
                        <option value="absent">Absent (assessed)</option>
                        <option value="unknown">Unknown</option>
                        <option value="not_assessed">Not assessed</option>
                        <option value="contradictory">Contradictory</option>
                      </select>
                      <Button type="submit" variant="secondary" className="min-h-10 px-2.5 text-xs">
                        Confirm
                      </Button>
                    </form>
                    <form action={deleteFindingFormAction}>
                      <input type="hidden" name="caseId" value={props.caseData.id} />
                      <input type="hidden" name="findingId" value={f.id} />
                      <button
                        type="submit"
                        aria-label={`Delete finding ${f.label}`}
                        className="grid size-10 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger"
                      >
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>

            <form action={findingAction} className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-12">
              <input type="hidden" name="caseId" value={props.caseData.id} />
              <div className="sm:col-span-3">
                <select name="domain" aria-label="Finding domain" className={inputClass}>
                  {FINDING_DOMAINS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-4">
                <input name="label" maxLength={200} placeholder="Add finding (e.g. Creatine kinase normal)" className={inputClass} required />
              </div>
              <div className="sm:col-span-3">
                <select name="state" aria-label="Finding state" defaultValue="present" className={inputClass}>
                  <option value="present">Present</option>
                  <option value="absent">Absent (assessed)</option>
                  <option value="unknown">Unknown</option>
                  <option value="not_assessed">Not assessed</option>
                  <option value="contradictory">Contradictory</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" className="w-full" disabled={findingPending}>
                  <Plus aria-hidden className="size-4" />
                  Add
                </Button>
              </div>
              {findingState.error && <p role="alert" className="sm:col-span-12 text-xs text-danger">{findingState.error}</p>}
            </form>
          </Card>

          {/* Ranked Differential Diagnosis */}
          <Card>
            <h2 className="text-base font-semibold">Ranked differential diagnosis</h2>
            <p className="mt-1 text-xs text-muted">
              Likely diagnoses, plausible alternatives and dangerous diagnoses to rule out are displayed separately without fabricated probability percentages.
            </p>

            <div className="mt-4 space-y-5">
              {(
                [
                  { key: "dangerous", heading: "Dangerous diagnoses to rule out first" },
                  { key: "likely", heading: "Likely diagnostic considerations" },
                  { key: "plausible", heading: "Plausible alternative diagnoses" },
                ] as const
              ).map((group) => {
                const items = groupedDiffs[group.key];
                return (
                  <div key={group.key}>
                    <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{group.heading}</h3>
                    {items.length === 0 ? (
                      <p className="mt-2 rounded-xl border border-dashed border-border p-3 text-xs text-muted">
                        None recorded yet in this tier. Run case analysis or add a working hypothesis below.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-3">
                        {items.map((d) => (
                          <li key={d.id} className="rounded-xl border border-border p-4 text-sm">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold">{d.diagnosis_name}</span>
                                  {d.icd_code && (
                                    <Link
                                      href={d.icd_entity_key ? `/app/icd/entity/${d.icd_entity_key}` : `/app/icd?q=${encodeURIComponent(d.diagnosis_name)}`}
                                      className="rounded-full bg-[var(--st-source-bg)] px-2.5 py-0.5 font-mono text-xs text-[var(--st-source)] hover:underline"
                                    >
                                      ICD-11 {d.icd_code}
                                    </Link>
                                  )}
                                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] uppercase text-muted">
                                    {d.urgency}
                                  </span>
                                  <FindingStateChip state={PROVENANCE_TO_CHIP[d.provenance] ?? "ai_interpretation"} />
                                </div>
                                {d.classification_requirements && (
                                  <p className="mt-1.5 text-xs text-muted">{d.classification_requirements}</p>
                                )}
                              </div>

                              <form action={updateDifferentialStatusFormAction} className="flex items-center gap-1.5">
                                <input type="hidden" name="caseId" value={props.caseData.id} />
                                <input type="hidden" name="diffId" value={d.id} />
                                <select
                                  name="clinician_status"
                                  defaultValue={d.clinician_status}
                                  aria-label={`Clinician assessment status for ${d.diagnosis_name}`}
                                  className="h-10 rounded-lg border border-border bg-surface px-2 text-xs"
                                >
                                  <option value="unreviewed">Unreviewed</option>
                                  <option value="considering">Considering</option>
                                  <option value="prioritised">Prioritised</option>
                                  <option value="deprioritised">Deprioritised</option>
                                  <option value="ruled_out">Ruled out</option>
                                </select>
                                <Button type="submit" variant="secondary" className="min-h-10 px-2.5 text-xs">
                                  Save
                                </Button>
                              </form>
                            </div>

                            {(d.supporting_findings.length > 0 || d.contradictory_findings.length > 0 || d.missing_information.length > 0) && (
                              <div className="mt-3 grid gap-2 border-t border-border pt-3 text-xs sm:grid-cols-3">
                                <div>
                                  <p className="font-semibold text-[var(--st-present)]">Supporting</p>
                                  <p className="mt-0.5 text-muted">{d.supporting_findings.join("; ") || "—"}</p>
                                </div>
                                <div>
                                  <p className="font-semibold text-[var(--st-contradictory)]">Against / Contradictory</p>
                                  <p className="mt-0.5 text-muted">{d.contradictory_findings.join("; ") || "—"}</p>
                                </div>
                                <div>
                                  <p className="font-semibold text-[var(--st-unknown)]">Missing info</p>
                                  <p className="mt-0.5 text-muted">{d.missing_information.join("; ") || "—"}</p>
                                </div>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            <form action={diffAction} className="mt-4 grid gap-2 border-t border-border pt-4 sm:grid-cols-12">
              <input type="hidden" name="caseId" value={props.caseData.id} />
              <div className="sm:col-span-3">
                <select name="category" aria-label="Differential tier" className={inputClass}>
                  <option value="likely">Likely</option>
                  <option value="plausible">Plausible alternative</option>
                  <option value="dangerous">Dangerous rule-out</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <input name="diagnosis_name" placeholder="Working diagnosis hypothesis" className={inputClass} required />
              </div>
              <div className="sm:col-span-2">
                <input name="icd_code" placeholder="ICD code" className={inputClass} />
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" variant="secondary" className="w-full" disabled={diffPending}>
                  Add hypothesis
                </Button>
              </div>
              {diffState.error && <p role="alert" className="sm:col-span-12 text-xs text-danger">{diffState.error}</p>}
            </form>
          </Card>

          {/* Investigations & Non-prescriptive Management Considerations */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="text-base font-semibold">Investigations under consideration</h2>
              <ul className="mt-3 space-y-2.5">
                {props.investigations.map((inv) => (
                  <li key={inv.id} className="rounded-xl border border-border p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{inv.name}</span>
                      <span className="rounded-full bg-surface-2 px-2 py-0.5 uppercase text-muted">{inv.urgency}</span>
                    </div>
                    {inv.rationale && <p className="mt-1 text-muted">{inv.rationale}</p>}
                    <form action={updateInvestigationStatusFormAction} className="mt-2 flex items-center gap-1.5">
                      <input type="hidden" name="caseId" value={props.caseData.id} />
                      <input type="hidden" name="invId" value={inv.id} />
                      <select name="status" defaultValue={inv.status} className="h-9 flex-1 rounded-lg border border-border bg-surface px-2 text-xs">
                        <option value="suggested">Suggested</option>
                        <option value="planned_outside_mediq">Planned outside MEDIQ</option>
                        <option value="completed">Completed</option>
                        <option value="deferred">Deferred</option>
                        <option value="not_indicated">Not indicated</option>
                      </select>
                      <Button type="submit" variant="secondary" className="min-h-9 px-2.5 text-xs">Update</Button>
                    </form>
                  </li>
                ))}
                {props.investigations.length === 0 && (
                  <li className="text-xs text-muted">No investigations logged yet.</li>
                )}
              </ul>
              <form action={invAction} className="mt-3 space-y-2 border-t border-border pt-3">
                <input type="hidden" name="caseId" value={props.caseData.id} />
                <input name="name" placeholder="Add investigation (e.g. Stat serum CK)" className={inputClass} required />
                <div className="grid grid-cols-2 gap-2">
                  <select name="category" className={inputClass}>
                    <option value="laboratory">Laboratory</option>
                    <option value="toxicology">Toxicology</option>
                    <option value="ecg">ECG</option>
                    <option value="neuroimaging">Neuroimaging</option>
                    <option value="rating_scale">Rating scale</option>
                    <option value="physical_medical">Medical/neurological</option>
                    <option value="specialist_consult">Specialist consult</option>
                  </select>
                  <select name="urgency" className={inputClass}>
                    <option value="stat">STAT</option>
                    <option value="urgent">Urgent</option>
                    <option value="routine">Routine</option>
                  </select>
                </div>
                <Button type="submit" variant="secondary" className="w-full" disabled={invPending}>
                  Add investigation
                </Button>
                {invState.error && <p role="alert" className="text-xs text-danger">{invState.error}</p>}
              </form>
            </Card>

            <Card>
              <h2 className="text-base font-semibold">Management considerations (non-prescriptive)</h2>
              <p className="mt-1 text-xs text-muted">Options and precautions only — never signed prescriptions.</p>
              <ul className="mt-3 space-y-2.5">
                {props.plans.map((p) => (
                  <li key={p.id} className="rounded-xl border border-border p-3 text-xs">
                    <p className="text-sm font-semibold">{p.title}</p>
                    <p className="mt-1 text-muted">{p.consideration_text}</p>
                    {p.precautions && <p className="mt-1 text-warning">Precaution: {p.precautions}</p>}
                    <form action={updatePlanDecisionFormAction} className="mt-2 flex items-center gap-1.5">
                      <input type="hidden" name="caseId" value={props.caseData.id} />
                      <input type="hidden" name="planId" value={p.id} />
                      <select name="clinician_decision" defaultValue={p.clinician_decision} className="h-9 flex-1 rounded-lg border border-border bg-surface px-2 text-xs">
                        <option value="pending">Pending review</option>
                        <option value="accepted_for_plan">Clinician considering</option>
                        <option value="deferred">Deferred</option>
                        <option value="not_applicable">Not applicable</option>
                      </select>
                      <Button type="submit" variant="secondary" className="min-h-9 px-2.5 text-xs">Save</Button>
                    </form>
                  </li>
                ))}
                {props.plans.length === 0 && (
                  <li className="text-xs text-muted">Run case analysis to review management considerations and precautions.</li>
                )}
              </ul>
            </Card>
          </div>

          {/* Clinical Documentation Assistant */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <FileText aria-hidden className="size-4 text-accent" />
                  <h2 className="text-base font-semibold">Clinical Documentation Assistant</h2>
                </div>
                <p className="mt-1 text-xs text-muted">
                  All 10 psychiatric note templates start strictly as unverified drafts until you explicitly accept them.
                </p>
              </div>

              <form action={gwAction} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="caseId" value={props.caseData.id} />
                <input type="hidden" name="workflow" value="case_document" />
                <input type="hidden" name="preferredModelId" value={selectedModel} />
                <select
                  name="docType"
                  value={selectedDocType}
                  onChange={(e) => setSelectedDocType(e.target.value)}
                  aria-label="Clinical document type"
                  className="h-11 rounded-lg border border-border-strong bg-surface px-3 text-sm"
                >
                  {DOC_TYPES.map((dt) => (
                    <option key={dt.value} value={dt.value}>{dt.label}</option>
                  ))}
                </select>
                <Button type="submit" variant="secondary" disabled={gwPending}>
                  Generate draft
                </Button>
              </form>
            </div>

            <div className="mt-4 space-y-4">
              {props.documents.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border p-4 text-xs text-muted">
                  Choose a template above to create an editable clinical document draft grounded strictly in recorded case fields.
                </p>
              ) : (
                props.documents.map((doc) => <DocumentDraftEditor key={doc.id} caseId={props.caseData.id} doc={doc} />)
              )}
            </div>
          </Card>
        </div>

        {/* Contextual Right Column: ICD-11, RAG, Pathways, Feedback */}
        <aside className="space-y-4">
          <Card>
            <div className="flex items-center gap-2">
              <ListTree aria-hidden className="size-4 text-accent" />
              <h2 className="text-sm font-semibold">WHO ICD-11 classification</h2>
            </div>
            <p className="mt-1 text-xs text-muted">
              Verify candidate codes via official WHO definitions or link a coding session to this case.
            </p>
            <ul className="mt-3 space-y-1.5 text-xs">
              {activeIcdSuggestions.length === 0 ? (
                <li className="text-muted">Run analysis or search <Link href="/app/icd" className="underline">WHO ICD-11</Link>.</li>
              ) : (
                activeIcdSuggestions.map((hit, idx) => (
                  <li key={`${hit.key ?? hit.title}-${idx}`}>
                    <Link
                      href={hit.key ? `/app/icd/entity/${hit.key}` : `/app/icd?q=${encodeURIComponent(hit.title)}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-2.5 py-2 hover:bg-accent-soft"
                    >
                      <span className="truncate font-medium">{hit.code ? `${hit.code} · ${hit.title}` : hit.title}</span>
                    </Link>
                  </li>
                ))
              )}
            </ul>

            {props.codingSessions.length > 0 && (
              <div className="mt-3 border-t border-border pt-3">
                <p className="text-[11px] font-semibold text-muted uppercase">Linked coding sessions</p>
                <ul className="mt-1.5 space-y-1 text-xs">
                  {props.codingSessions.map((cs) => (
                    <li key={cs.id}>
                      <Link href="/app/icd/sessions" className="text-accent-strong hover:underline">
                        {cs.title} ({cs.release_id})
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <form action={icdAction} className="mt-3 space-y-2 border-t border-border pt-3">
              <input type="hidden" name="caseId" value={props.caseData.id} />
              <input
                name="title"
                defaultValue={`Case coding · ${props.caseData.title.slice(0, 80)}`}
                aria-label="New coding session title"
                className={inputClass}
                required
              />
              <Button type="submit" variant="secondary" className="w-full" disabled={icdPending}>
                Create linked ICD coding session
              </Button>
              {icdState.error && <p role="alert" className="text-xs text-danger">{icdState.error}</p>}
              {icdState.ok && <p role="status" className="text-xs text-accent-strong">{icdState.ok}</p>}
            </form>
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <BookOpen aria-hidden className="size-4 text-accent" />
              <h2 className="text-sm font-semibold">Retrieved evidence &amp; pathways (Layer 2 RAG)</h2>
            </div>
            {activeRagChunks.length === 0 ? (
              <p className="mt-2 text-xs text-muted">
                No published knowledge chunks matched yet. Only faculty-reviewed and published Knowledge Library articles and Pathways enter RAG retrieval.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {activeRagChunks.map((ch) => (
                  <li key={ch.id} className="rounded-xl border border-border p-3 text-xs">
                    <p className="font-semibold">{ch.source_title}</p>
                    <p className="text-[11px] text-muted">{ch.publisher} · {ch.licence}</p>
                    <p className="mt-1.5 line-clamp-4 text-muted">{ch.chunk_text}</p>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/app/clinical/pathways"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-accent-strong hover:underline"
            >
              <GitBranch aria-hidden className="size-3.5" />
              Open 12 Psychiatry pathways
            </Link>
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <Cpu aria-hidden className="size-4 text-accent" />
              <h2 className="text-sm font-semibold">AI audit trail &amp; clinician feedback</h2>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              {props.recentRuns.map((run) => (
                <li key={run.id} className="rounded-lg bg-surface-2 p-2.5">
                  <div className="flex items-center justify-between gap-2 font-medium">
                    <span>{run.workflow}</span>
                    <span className="capitalize">{run.status.replace("_", " ")}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {run.model_registry_id ?? "Deterministic/RAG"} · PII stripped: {run.redactions_applied} · Verified citations: {run.verified_citations}
                  </p>
                </li>
              ))}
              {props.recentRuns.length === 0 && (
                <li className="text-muted">No gateway executions recorded yet for this case.</li>
              )}
            </ul>

            {props.recentRuns[0] && (
              <form action={fbAction} className="mt-3 space-y-2 border-t border-border pt-3">
                <input type="hidden" name="caseId" value={props.caseData.id} />
                <input type="hidden" name="runId" value={props.recentRuns[0].id} />
                <label htmlFor="ai-fb-rating" className="block text-[11px] font-medium text-muted">
                  Report output quality / safety event
                </label>
                <select id="ai-fb-rating" name="rating" className={inputClass}>
                  <option value="helpful">Helpful &amp; clinically sound</option>
                  <option value="needs_correction">Needs clinical nuance correction</option>
                  <option value="unsafe_or_inaccurate">Unsafe or inaccurate (escalate to safety queue)</option>
                </select>
                <input name="comment" placeholder="Optional anonymised governance note" className={inputClass} />
                <Button type="submit" variant="secondary" className="w-full" disabled={fbPending}>
                  Submit clinical feedback
                </Button>
                {fbState.error && <p role="alert" className="text-xs text-danger">{fbState.error}</p>}
                {fbState.ok && <p role="status" className="text-xs text-accent-strong">{fbState.ok}</p>}
              </form>
            )}
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <FlaskConical aria-hidden className="size-4 text-accent" />
              <h2 className="text-sm font-semibold">Case narrative</h2>
            </div>
            <p className="mt-2 text-xs text-muted whitespace-pre-line">
              {props.caseData.narrative || "No free-text narrative entered."}
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function DocumentDraftEditor({ caseId, doc }: { caseId: string; doc: DocumentRow }) {
  const [state, action, pending] = useActionState<CaseActionResult, FormData>(saveDocumentAction, {});
  const accepted = doc.status === "clinician_accepted";
  return (
    <form action={action} className="rounded-xl border border-border p-4 space-y-3">
      <input type="hidden" name="caseId" value={caseId} />
      <input type="hidden" name="docId" value={doc.id} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              accepted
                ? "bg-[var(--st-confirmed-bg)] text-[var(--st-confirmed)]"
                : "bg-[var(--st-unknown-bg)] text-[var(--st-unknown)]"
            }`}
          >
            {accepted ? <BadgeCheck aria-hidden className="size-3.5" /> : <AlertTriangle aria-hidden className="size-3.5" />}
            {accepted ? "Clinician accepted" : "Draft — unverified"}
          </span>
          <span className="text-xs text-muted uppercase">{doc.doc_type.replace("_", " ")} · v{doc.version}</span>
        </div>
      </div>

      <input name="title" defaultValue={doc.title} aria-label="Document title" className={inputClass} required />
      <textarea
        name="content_markdown"
        rows={8}
        defaultValue={doc.content_markdown}
        aria-label="Document markdown draft"
        className={`${inputClass} min-h-40 py-2 font-mono text-xs`}
        required
      />

      {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-xs text-accent-strong">{state.ok}</p>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="intent" value="save" variant="secondary" disabled={pending}>
          Save draft edits
        </Button>
        {!accepted && (
          <Button type="submit" name="intent" value="accept" disabled={pending}>
            <BadgeCheck aria-hidden className="size-4" />
            Accept as clinician-reviewed
          </Button>
        )}
      </div>
    </form>
  );
}
