"use client";

import { useState } from "react";
import { AlertTriangle, MessageSquare, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import type { VivaTurnEvaluationResult } from "@/lib/ai/viva";

export type VivaSessionItem = {
  id: string;
  mode: "viva" | "short_case" | "long_case" | "osce";
  category_slug: string;
  difficulty: string;
  title: string;
  scenario_prompt: string;
  model_points: string[];
  status: "active" | "completed";
  overall_rubric: Record<string, number>;
  final_feedback: string | null;
  recommended_topics: string[];
  started_at: string;
};

export type VivaTurnItem = {
  id: string;
  session_id: string;
  turn_index: number;
  speaker: "examiner" | "candidate";
  content: string;
  rubric_scores: Record<string, number>;
  hint_text: string | null;
};

const RUBRIC_LABELS: Array<{ key: string; label: string }> = [
  { key: "factual_accuracy", label: "Factual accuracy" },
  { key: "clinical_reasoning", label: "Clinical reasoning" },
  { key: "diagnostic_formulation", label: "Diagnostic formulation" },
  { key: "management", label: "Management" },
  { key: "completeness", label: "Completeness" },
  { key: "communication", label: "Communication" },
  { key: "organisation", label: "Organisation" },
];

const CURATED_PRESETS = [
  {
    mode: "osce" as const,
    category_slug: "mood-disorders",
    title: "OSCE: Initiating Lithium Prophylaxis & Toxicity Counselling",
    scenario_prompt:
      "Counsel an adult recovering from acute mania on starting lithium carbonate, baseline tests, 12h level timing, interacting drugs and red-flag toxicity.",
    model_points: [
      "Verify baseline RFT/eGFR, TSH, Ca2+, ECG >=50y and pregnancy precautions",
      "12-hour post-dose trough blood monitoring schedule",
      "Avoid NSAIDs, thiazides and ACE inhibitors; maintain steady hydration/salt",
      "Toxicity red flags: coarse tremor, ataxia, vomiting/diarrhoea, slurred speech, confusion",
    ],
  },
  {
    mode: "short_case" as const,
    category_slug: "emergency-psychiatry",
    title: "Short Case: Acute Confusion, Fever & Lead-Pipe Rigidity",
    scenario_prompt:
      "A 26-year-old develops hyperthermia 39.3C, generalised lead-pipe rigidity, autonomic lability and mutism 72h after parenteral haloperidol.",
    model_points: [
      "Immediate neuroleptic malignant syndrome (NMS) suspect & hold dopamine antagonist",
      "Differentiate from malignant catatonia and serotonin syndrome (rigidity vs clonus)",
      "Stat serum CK, renal function, electrolytes, blood cultures & exclude CNS infection",
      "ICU hydration, cooling and specialist lorazepam/bromocriptine/dantrolene consideration",
    ],
  },
  {
    mode: "long_case" as const,
    category_slug: "psychotic-disorders",
    title: "Long Case: First-Episode Psychosis Formulation & ICD-11 Classification",
    scenario_prompt:
      "A 21-year-old presents with 6 weeks of auditory running commentary, passivity experiences and social withdrawal, alongside daily cannabis exposure over 6 months.",
    model_points: [
      "Establish timeline relative to cannabis use to separate substance-induced psychosis vs 6A20 Schizophrenia",
      "Evaluate WHO ICD-11 >= 1 month duration & characteristic positive/disorganisation symptoms",
      "Organic workup (CBC, CMP, TSH, glucose/lipids, UDS, baseline ECG)",
      "Biopsychosocial formulation, family psychoeducation & suicide/violence risk safety assessment",
    ],
  },
];

export function VivaSimulatorWorkspace({
  initialSessions,
  initialTurnsBySession,
  signedIn,
}: {
  initialSessions: VivaSessionItem[];
  initialTurnsBySession: Record<string, VivaTurnItem[]>;
  signedIn: boolean;
}) {
  const [sessions, setSessions] = useState(initialSessions);
  const [turnsBySession, setTurnsBySession] = useState(initialTurnsBySession);
  const [activeId, setActiveId] = useState<string>(initialSessions[0]?.id ?? "");

  const [mode, setMode] = useState<"viva" | "short_case" | "long_case" | "osce">("viva");
  const [difficulty, setDifficulty] = useState<"foundation" | "postgraduate" | "specialist">("postgraduate");
  const [customTitle, setCustomTitle] = useState(CURATED_PRESETS[0].title);
  const [customScenario, setCustomScenario] = useState(CURATED_PRESETS[0].scenario_prompt);
  const [customPoints, setCustomPoints] = useState(CURATED_PRESETS[0].model_points);

  const [answer, setAnswer] = useState("");
  const [requestHint, setRequestHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeSession = sessions.find((s) => s.id === activeId) ?? null;
  const activeTurns = activeSession ? turnsBySession[activeSession.id] ?? [] : [];
  const latestRubric =
    activeSession?.status === "completed"
      ? activeSession.overall_rubric
      : [...activeTurns].reverse().find((t) => t.speaker === "examiner" && Object.keys(t.rubric_scores ?? {}).length > 0)?.rubric_scores ?? null;

  const startSession = async (preset?: (typeof CURATED_PRESETS)[number]) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = preset
        ? {
            mode: preset.mode,
            category_slug: preset.category_slug,
            difficulty,
            title: preset.title,
            scenario_prompt: preset.scenario_prompt,
            model_points: preset.model_points,
          }
        : {
            mode,
            category_slug: "psychotic-disorders",
            difficulty,
            title: customTitle,
            scenario_prompt: customScenario,
            model_points: customPoints,
          };
      const res = await fetch("/api/v1/viva/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { success: boolean; data?: { session: VivaSessionItem }; error?: { message: string } };
      if (!json.success || !json.data) {
        setError(json.error?.message || "Failed to start viva session.");
        return;
      }
      const created = json.data.session;
      setSessions((prev) => [created, ...prev]);
      setTurnsBySession((prev) => ({
        ...prev,
        [created.id]: [
          {
            id: "opening",
            session_id: created.id,
            turn_index: 1,
            speaker: "examiner",
            content: `Examiner (${created.difficulty}): ${created.scenario_prompt}\n\nPresent your initial structured clinical reasoning and safety priorities.`,
            rubric_scores: {},
            hint_text: null,
          },
        ],
      }));
      setActiveId(created.id);
    } catch {
      setError("Network error starting viva session.");
    } finally {
      setBusy(false);
    }
  };

  const sendTurn = async (completeSession: boolean) => {
    if (!activeSession || !answer.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/viva/sessions/${activeSession.id}/turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer, requestHint, completeSession }),
      });
      const json = (await res.json()) as { success: boolean; data?: VivaTurnEvaluationResult; error?: { message: string } };
      if (!json.success || !json.data) {
        setError(json.error?.message || "Could not evaluate viva response.");
        return;
      }
      const evalRes = json.data;
      setTurnsBySession((prev) => {
        const cur = prev[activeSession.id] ?? [];
        const baseIdx = cur.length + 1;
        return {
          ...prev,
          [activeSession.id]: [
            ...cur,
            {
              id: `cand-${Date.now()}`,
              session_id: activeSession.id,
              turn_index: baseIdx,
              speaker: "candidate",
              content: answer,
              rubric_scores: {},
              hint_text: null,
            },
            {
              id: `exam-${Date.now() + 1}`,
              session_id: activeSession.id,
              turn_index: baseIdx + 1,
              speaker: "examiner",
              content: `${evalRes.output.examiner_feedback}\n\nNext question: ${evalRes.output.follow_up_question}`,
              rubric_scores: evalRes.output.rubric_scores,
              hint_text: evalRes.output.hint ?? null,
            },
          ],
        };
      });

      if (evalRes.output.session_complete) {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSession.id
              ? {
                  ...s,
                  status: "completed",
                  overall_rubric: evalRes.output.rubric_scores,
                  final_feedback: evalRes.output.examiner_feedback,
                  recommended_topics: evalRes.output.recommended_revision_topics,
                }
              : s,
          ),
        );
      }

      setNotice(evalRes.notice);
      setAnswer("");
      setRequestHint(false);
    } catch {
      setError("Network error submitting viva response.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border-warning/30 bg-[var(--st-unknown-bg)]/35">
        <p className="flex items-center gap-2 text-xs font-medium text-[var(--st-unknown)]">
          <AlertTriangle aria-hidden className="size-4 shrink-0" />
          AI examiner feedback is structured practice feedback via mediq-intelligence — never a formal examination result or competence certification.
        </p>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold">Launch Psychiatry Viva / OSCE station</h2>
            <div className="space-y-2">
              {CURATED_PRESETS.map((p) => (
                <button
                  key={p.title}
                  type="button"
                  disabled={!signedIn || busy}
                  onClick={() => startSession(p)}
                  className="w-full rounded-xl border border-border p-3 text-left text-xs hover:border-accent hover:bg-accent-soft/40 disabled:opacity-50"
                >
                  <span className="font-semibold text-accent-strong uppercase">{p.mode.replace("_", " ")}</span>
                  <p className="mt-0.5 text-sm font-semibold text-text">{p.title}</p>
                </button>
              ))}
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="text-sm font-semibold">Custom Viva / Short / Long Case</h3>
            <div className="grid grid-cols-2 gap-2">
              <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className={inputClass}>
                <option value="viva">Viva voce</option>
                <option value="short_case">Short case</option>
                <option value="long_case">Long case</option>
                <option value="osce">OSCE</option>
              </select>
              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)} className={inputClass}>
                <option value="foundation">Foundation</option>
                <option value="postgraduate">Postgraduate</option>
                <option value="specialist">Specialist</option>
              </select>
            </div>
            <input value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} className={inputClass} />
            <textarea
              rows={3}
              value={customScenario}
              onChange={(e) => {
                setCustomScenario(e.target.value);
                setCustomPoints(["Diagnostic reasoning", "Safety triage", "Investigations", "Management & ethics"]);
              }}
              className={`${inputClass} min-h-20 py-2 text-xs`}
            />
            <Button type="button" variant="secondary" disabled={!signedIn || busy} onClick={() => startSession()}>
              <Sparkles aria-hidden className="size-4" />
              Start custom session
            </Button>
          </Card>

          {sessions.length > 0 && (
            <Card className="space-y-2">
              <h3 className="text-sm font-semibold">Your sessions ({sessions.length})</h3>
              <ul className="space-y-1.5 text-xs">
                {sessions.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(s.id)}
                      className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                        s.id === activeId ? "bg-accent-soft font-medium text-accent-strong" : "hover:bg-surface-2"
                      }`}
                    >
                      <span className="block truncate">{s.title}</span>
                      <span className="text-[11px] text-muted uppercase">{s.mode} · {s.status}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {!activeSession ? (
            <Card className="py-16 text-center text-sm text-muted">
              <MessageSquare aria-hidden className="mx-auto mb-3 size-8 text-accent" />
              Select a curated OSCE / Viva station on the left to start an adaptive session.
            </Card>
          ) : (
            <>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <span className="text-xs font-semibold text-accent uppercase">
                      {activeSession.mode.replace("_", " ")} · {activeSession.difficulty}
                    </span>
                    <h2 className="text-base font-semibold">{activeSession.title}</h2>
                  </div>
                  <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-medium capitalize">
                    {activeSession.status}
                  </span>
                </div>

                <div className="space-y-3">
                  {activeTurns.map((t) => (
                    <div
                      key={t.id}
                      className={`rounded-xl p-4 text-sm whitespace-pre-line ${
                        t.speaker === "examiner"
                          ? "border border-border bg-surface-2"
                          : "ml-4 border border-accent/30 bg-accent-soft/40"
                      }`}
                    >
                      <p className="mb-1 text-[11px] font-semibold text-muted uppercase">
                        {t.speaker === "examiner" ? "Examiner" : "Your response"} (Turn {t.turn_index})
                      </p>
                      {t.content}
                      {t.hint_text && (
                        <p className="mt-2 rounded-lg bg-surface p-2 text-xs text-accent-strong">
                          Hint: {t.hint_text}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {notice && <p role="status" className="text-xs text-accent-strong">{notice}</p>}
                {error && <p role="alert" className="text-xs text-danger">{error}</p>}

                {activeSession.status === "active" && (
                  <div className="space-y-3 border-t border-border pt-4">
                    <label htmlFor="viva-answer" className="block text-xs font-medium text-muted">
                      Structured clinical response
                    </label>
                    <textarea
                      id="viva-answer"
                      rows={4}
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                      placeholder="Present diagnostic criteria, differentials, immediate safety checks, investigations and management reasoning..."
                      className={`${inputClass} min-h-28 py-2.5`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex cursor-pointer items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={requestHint}
                          onChange={(e) => setRequestHint(e.target.checked)}
                          className="size-4 accent-[var(--accent)]"
                        />
                        Request examiner hint if missing a domain
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" disabled={busy || answer.trim().length < 5} onClick={() => sendTurn(false)}>
                          <Send aria-hidden className="size-4" />
                          {busy ? "Evaluating…" : "Submit response"}
                        </Button>
                        <Button type="button" variant="secondary" disabled={busy || answer.trim().length < 5} onClick={() => sendTurn(true)}>
                          Submit &amp; finish viva
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </Card>

              {latestRubric && (
                <Card>
                  <h3 className="text-sm font-semibold">7-Dimension Viva Evaluation Rubric (1–5)</h3>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {RUBRIC_LABELS.map((r) => (
                      <div key={r.key} className="rounded-xl bg-surface-2 p-3 text-xs">
                        <p className="text-muted">{r.label}</p>
                        <p className="mt-1 text-lg font-semibold">{latestRubric[r.key] ?? "—"} / 5</p>
                      </div>
                    ))}
                  </div>
                  {activeSession.recommended_topics.length > 0 && (
                    <div className="mt-4 border-t border-border pt-3 text-xs">
                      <p className="font-semibold text-muted uppercase">Recommended revision areas</p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
                        {activeSession.recommended_topics.map((rt) => <li key={rt}>{rt}</li>)}
                      </ul>
                    </div>
                  )}
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
