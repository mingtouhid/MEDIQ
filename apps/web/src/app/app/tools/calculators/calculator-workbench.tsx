"use client";

import { useActionState, useState } from "react";
import { Calculator, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/page-header";
import { inputClass } from "@/components/ui/auth-card";
import {
  calculateAnionGap,
  calculateBmi,
  calculateCorrectedCalcium,
  calculateDoseEquivalents,
  calculateDrugDoseAdjustment,
  calculateQtc,
  calculateRenalFunction,
  interpretAbg,
  interpretElectrolytes,
  type CalcResult,
} from "@/lib/tools/calculators";
import { saveToolSessionAction, type ToolSaveState } from "../actions";

type CalcId =
  | "qtc"
  | "renal"
  | "bmi"
  | "dose_adjustment"
  | "corrected_calcium"
  | "anion_gap"
  | "abg"
  | "electrolytes"
  | "equivalents";

const CALC_MENU: Array<{ id: CalcId; label: string }> = [
  { id: "qtc", label: "ECG / QTc" },
  { id: "renal", label: "Renal (eGFR & CrCl)" },
  { id: "dose_adjustment", label: "Dose adjustment" },
  { id: "bmi", label: "BMI (WHO & South Asian)" },
  { id: "corrected_calcium", label: "Corrected Calcium" },
  { id: "anion_gap", label: "Anion Gap" },
  { id: "abg", label: "ABG Interpreter" },
  { id: "electrolytes", label: "Electrolytes (Na/K/Mg)" },
  { id: "equivalents", label: "CPZ / Diazepam eq" },
];

export function CalculatorWorkbench({
  cases,
  signedIn,
}: {
  cases: Array<{ id: string; title: string }>;
  signedIn: boolean;
}) {
  const [active, setActive] = useState<CalcId>("qtc");
  const [result, setResult] = useState<CalcResult | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [saveState, saveAction, savePending] = useActionState<ToolSaveState, FormData>(saveToolSessionAction, {});

  // Form inputs cleanly grouped
  const [qtMs, setQtMs] = useState("420");
  const [hrBpm, setHrBpm] = useState("80");
  const [sex, setSex] = useState<"female" | "male">("female");
  const [age, setAge] = useState("35");
  const [scr, setScr] = useState("0.9");
  const [weight, setWeight] = useState("65");
  const [height, setHeight] = useState("168");
  const [adjAgent, setAdjAgent] = useState<"lithium" | "risperidone" | "venlafaxine" | "escitalopram" | "lorazepam" | "gabapentin">("lithium");
  const [crclInput, setCrclInput] = useState("45");
  const [hepatic, setHepatic] = useState<"none" | "mild_moderate" | "severe">("none");
  const [caVal, setCaVal] = useState("9.2");
  const [albVal, setAlbVal] = useState("3.5");
  const [naVal, setNaVal] = useState("138");
  const [clVal, setClVal] = useState("102");
  const [hco3Val, setHco3Val] = useState("24");
  const [phVal, setPhVal] = useState("7.38");
  const [paco2Val, setPaco2Val] = useState("40");
  const [kVal, setKVal] = useState("4.1");
  const [mgVal, setMgVal] = useState("2.0");
  const [eqMode, setEqMode] = useState<"antipsychotic_cpz" | "benzodiazepine_diazepam">("antipsychotic_cpz");
  const [eqAgent, setEqAgent] = useState("risperidone");
  const [eqMg, setEqMg] = useState("4");
  const [caseId, setCaseId] = useState("");

  const compute = () => {
    setCalcError(null);
    try {
      let r: CalcResult;
      switch (active) {
        case "qtc":
          r = calculateQtc({ qtMs: Number(qtMs), heartRateBpm: Number(hrBpm), sex });
          break;
        case "renal":
          r = calculateRenalFunction({
            ageYears: Number(age),
            sex,
            serumCreatinineMgDl: Number(scr),
            weightKg: Number(weight),
          });
          break;
        case "bmi":
          r = calculateBmi(Number(weight), Number(height));
          break;
        case "dose_adjustment":
          r = calculateDrugDoseAdjustment({
            agent: adjAgent,
            crClMlMin: Number(crclInput),
            hepaticImpairment: hepatic,
          });
          break;
        case "corrected_calcium":
          r = calculateCorrectedCalcium(Number(caVal), Number(albVal));
          break;
        case "anion_gap":
          r = calculateAnionGap({
            sodium: Number(naVal),
            chloride: Number(clVal),
            bicarbonate: Number(hco3Val),
            albuminGDl: albVal.trim() ? Number(albVal) : undefined,
          });
          break;
        case "abg":
          r = interpretAbg({ ph: Number(phVal), paco2MmHg: Number(paco2Val), hco3MmolL: Number(hco3Val) });
          break;
        case "electrolytes":
          r = interpretElectrolytes({
            sodium: Number(naVal),
            potassium: Number(kVal),
            magnesiumMgDl: Number(mgVal),
          });
          break;
        case "equivalents":
          r = calculateDoseEquivalents({ mode: eqMode, agent: eqAgent, dailyMg: Number(eqMg) });
          break;
      }
      setResult(r);
    } catch (err) {
      setResult(null);
      setCalcError(err instanceof Error ? err.message : "Invalid calculator parameters.");
    }
  };

  const activeTitle = CALC_MENU.find((c) => c.id === active)?.label ?? "Calculator";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Select calculator">
        {CALC_MENU.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active === item.id}
            onClick={() => {
              setActive(item.id);
              setResult(null);
              setCalcError(null);
            }}
            className={`min-h-10 rounded-lg border px-3 text-xs font-medium transition-colors ${
              active === item.id
                ? "border-accent bg-accent-soft text-accent-strong"
                : "border-border bg-surface text-muted hover:text-text"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="space-y-4 self-start">
          <div className="flex items-center gap-2">
            <Calculator aria-hidden className="size-4 text-accent" />
            <h2 className="text-base font-semibold">{activeTitle} inputs</h2>
          </div>

          {active === "qtc" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="calc-qt-ms" className="mb-1 block text-xs text-muted">QT interval (ms)</label>
                <input id="calc-qt-ms" type="number" value={qtMs} onChange={(e) => setQtMs(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-hr-bpm" className="mb-1 block text-xs text-muted">Heart rate (bpm)</label>
                <input id="calc-hr-bpm" type="number" value={hrBpm} onChange={(e) => setHrBpm(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-qtc-sex" className="mb-1 block text-xs text-muted">Sex cutoff</label>
                <select id="calc-qtc-sex" value={sex} onChange={(e) => setSex(e.target.value as "female" | "male")} className={inputClass}>
                  <option value="female">Female (&gt;= 470 ms prolonged)</option>
                  <option value="male">Male (&gt;= 450 ms prolonged)</option>
                </select>
              </div>
            </div>
          )}

          {active === "renal" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="calc-renal-age" className="mb-1 block text-xs text-muted">Age (years &gt;= 18)</label>
                <input id="calc-renal-age" type="number" value={age} onChange={(e) => setAge(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-renal-sex" className="mb-1 block text-xs text-muted">Sex</label>
                <select id="calc-renal-sex" value={sex} onChange={(e) => setSex(e.target.value as "female" | "male")} className={inputClass}>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                </select>
              </div>
              <div>
                <label htmlFor="calc-renal-scr" className="mb-1 block text-xs text-muted">Serum creatinine (mg/dL)</label>
                <input id="calc-renal-scr" type="number" step="0.01" value={scr} onChange={(e) => setScr(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-renal-weight" className="mb-1 block text-xs text-muted">Weight (kg)</label>
                <input id="calc-renal-weight" type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {active === "bmi" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="calc-bmi-weight" className="mb-1 block text-xs text-muted">Weight (kg)</label>
                <input id="calc-bmi-weight" type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-bmi-height" className="mb-1 block text-xs text-muted">Height (cm)</label>
                <input id="calc-bmi-height" type="number" step="0.1" value={height} onChange={(e) => setHeight(e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {active === "dose_adjustment" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="calc-adj-agent" className="mb-1 block text-xs text-muted">Psychotropic agent</label>
                <select id="calc-adj-agent" value={adjAgent} onChange={(e) => setAdjAgent(e.target.value as typeof adjAgent)} className={inputClass}>
                  <option value="lithium">Lithium</option>
                  <option value="risperidone">Risperidone</option>
                  <option value="venlafaxine">Venlafaxine</option>
                  <option value="escitalopram">Escitalopram</option>
                  <option value="lorazepam">Lorazepam (LOT)</option>
                  <option value="gabapentin">Gabapentin</option>
                </select>
              </div>
              <div>
                <label htmlFor="calc-adj-crcl" className="mb-1 block text-xs text-muted">CrCl (mL/min)</label>
                <input id="calc-adj-crcl" type="number" value={crclInput} onChange={(e) => setCrclInput(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-adj-hepatic" className="mb-1 block text-xs text-muted">Hepatic status</label>
                <select id="calc-adj-hepatic" value={hepatic} onChange={(e) => setHepatic(e.target.value as typeof hepatic)} className={inputClass}>
                  <option value="none">Preserved</option>
                  <option value="mild_moderate">Mild–Moderate</option>
                  <option value="severe">Severe / Cirrhosis</option>
                </select>
              </div>
            </div>
          )}

          {active === "corrected_calcium" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="calc-ca" className="mb-1 block text-xs text-muted">Total serum Ca2+ (mg/dL)</label>
                <input id="calc-ca" type="number" step="0.1" value={caVal} onChange={(e) => setCaVal(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-ca-alb" className="mb-1 block text-xs text-muted">Serum Albumin (g/dL)</label>
                <input id="calc-ca-alb" type="number" step="0.1" value={albVal} onChange={(e) => setAlbVal(e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {active === "anion_gap" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="calc-ag-na" className="mb-1 block text-xs text-muted">Na+ (mEq/L)</label>
                <input id="calc-ag-na" type="number" value={naVal} onChange={(e) => setNaVal(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-ag-cl" className="mb-1 block text-xs text-muted">Cl- (mEq/L)</label>
                <input id="calc-ag-cl" type="number" value={clVal} onChange={(e) => setClVal(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-ag-hco3" className="mb-1 block text-xs text-muted">HCO3- (mEq/L)</label>
                <input id="calc-ag-hco3" type="number" value={hco3Val} onChange={(e) => setHco3Val(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-ag-alb" className="mb-1 block text-xs text-muted">Albumin (g/dL, optional)</label>
                <input id="calc-ag-alb" type="number" step="0.1" value={albVal} onChange={(e) => setAlbVal(e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {active === "abg" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="calc-abg-ph" className="mb-1 block text-xs text-muted">Arterial pH</label>
                <input id="calc-abg-ph" type="number" step="0.01" value={phVal} onChange={(e) => setPhVal(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-abg-paco2" className="mb-1 block text-xs text-muted">PaCO2 (mmHg)</label>
                <input id="calc-abg-paco2" type="number" step="0.5" value={paco2Val} onChange={(e) => setPaco2Val(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-abg-hco3" className="mb-1 block text-xs text-muted">HCO3- (mmol/L)</label>
                <input id="calc-abg-hco3" type="number" step="0.5" value={hco3Val} onChange={(e) => setHco3Val(e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {active === "electrolytes" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="calc-ely-na" className="mb-1 block text-xs text-muted">Na+ (mmol/L)</label>
                <input id="calc-ely-na" type="number" step="0.5" value={naVal} onChange={(e) => setNaVal(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-ely-k" className="mb-1 block text-xs text-muted">K+ (mmol/L)</label>
                <input id="calc-ely-k" type="number" step="0.1" value={kVal} onChange={(e) => setKVal(e.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="calc-ely-mg" className="mb-1 block text-xs text-muted">Mg2+ (mg/dL)</label>
                <input id="calc-ely-mg" type="number" step="0.1" value={mgVal} onChange={(e) => setMgVal(e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {active === "equivalents" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="calc-eq-mode" className="mb-1 block text-xs text-muted">Class</label>
                <select
                  id="calc-eq-mode"
                  value={eqMode}
                  onChange={(e) => {
                    const next = e.target.value as typeof eqMode;
                    setEqMode(next);
                    setEqAgent(next === "antipsychotic_cpz" ? "risperidone" : "lorazepam");
                  }}
                  className={inputClass}
                >
                  <option value="antipsychotic_cpz">Antipsychotic CPZ eq</option>
                  <option value="benzodiazepine_diazepam">Benzodiazepine Diazepam eq</option>
                </select>
              </div>
              <div>
                <label htmlFor="calc-eq-agent" className="mb-1 block text-xs text-muted">Agent</label>
                <select id="calc-eq-agent" value={eqAgent} onChange={(e) => setEqAgent(e.target.value)} className={inputClass}>
                  {eqMode === "antipsychotic_cpz"
                    ? ["haloperidol", "risperidone", "olanzapine", "quetiapine", "aripiprazole", "clozapine"].map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))
                    : ["lorazepam", "clonazepam", "alprazolam", "chlordiazepoxide"].map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                </select>
              </div>
              <div>
                <label htmlFor="calc-eq-mg" className="mb-1 block text-xs text-muted">Total daily mg</label>
                <input id="calc-eq-mg" type="number" step="0.25" value={eqMg} onChange={(e) => setEqMg(e.target.value)} className={inputClass} />
              </div>
            </div>
          )}

          {calcError && <p role="alert" className="text-xs text-danger">{calcError}</p>}
          <Button type="button" onClick={compute}>Calculate deterministically</Button>
        </Card>

        <Card className="space-y-4">
          {!result ? (
            <div className="py-10 text-center text-sm text-muted">
              Enter parameters and press &ldquo;Calculate deterministically&rdquo;. Assumptions, units and limitations display here.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-accent uppercase">{activeTitle} result</p>
                  <p className="mt-1 text-2xl font-semibold">{result.valueLabel}</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium uppercase ${
                    result.severity === "critical" || result.severity === "warning"
                      ? "bg-[var(--st-contradictory-bg)] text-[var(--st-contradictory)]"
                      : result.severity === "caution"
                        ? "bg-[var(--st-unknown-bg)] text-[var(--st-unknown)]"
                        : "bg-[var(--st-confirmed-bg)] text-[var(--st-confirmed)]"
                  }`}
                >
                  {result.severity === "normal" ? <CheckCircle2 aria-hidden className="size-3.5" /> : <AlertTriangle aria-hidden className="size-3.5" />}
                  {result.severity}
                </span>
              </div>

              <p className="rounded-xl bg-surface-2 p-3 text-sm font-medium">{result.band}</p>

              <div className="space-y-2 text-xs">
                <p className="font-semibold text-muted uppercase">Clinical details</p>
                <ul className="list-disc space-y-1 pl-4 text-text">
                  {result.details.map((d) => <li key={d}>{d}</li>)}
                </ul>
              </div>

              <div className="grid gap-3 border-t border-border pt-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-muted uppercase">Equations &amp; assumptions</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
                    {result.assumptions.map((a) => <li key={a}>{a}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-muted uppercase">Clinical limitations</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
                    {result.limitations.map((l) => <li key={l}>{l}</li>)}
                  </ul>
                </div>
              </div>

              {signedIn && (
                <form action={saveAction} className="space-y-2 border-t border-border pt-3">
                  <input type="hidden" name="toolSlug" value="medical-calculators" />
                  <input type="hidden" name="title" value={`${activeTitle}: ${result.valueLabel}`} />
                  <input type="hidden" name="severityBand" value={result.band.slice(0, 115)} />
                  <input type="hidden" name="interpretation" value={`${result.valueLabel} — ${result.band}`} />
                  <div className="flex flex-wrap gap-2">
                    <select value={caseId} onChange={(e) => setCaseId(e.target.value)} name="caseId" aria-label="Attach to case" className="h-10 flex-1 rounded-lg border border-border bg-surface px-2 text-xs">
                      <option value="">Save to personal history only</option>
                      {cases.map((c) => <option key={c.id} value={c.id}>Link case: {c.title}</option>)}
                    </select>
                    <Button type="submit" variant="secondary" disabled={savePending}>
                      {savePending ? "Saving…" : "Save log"}
                    </Button>
                  </div>
                  {saveState.error && <p role="alert" className="text-xs text-danger">{saveState.error}</p>}
                  {saveState.ok && <p role="status" className="text-xs text-accent-strong">{saveState.ok}</p>}
                </form>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
