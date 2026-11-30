import Link from "next/link";
import { ArrowRight, Calculator, ClipboardList, Lock, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { ToolTabs } from "@/components/tools/tool-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deleteToolSessionAction } from "./actions";

export const metadata = { title: "Tools · Scales & calculators" };

type ClinicalToolRow = {
  slug: string;
  kind: string;
  short_name: string;
  title: string;
  summary: string;
  licence_status: string;
  licence_holder: string;
};

type SessionRow = {
  id: string;
  tool_slug: string;
  title: string;
  raw_score: number | null;
  max_score: number | null;
  severity_band: string | null;
  interpretation: string;
  assessed_at: string;
};

function toolHref(t: ClinicalToolRow): string {
  if (t.kind === "mse") return "/app/tools/mse";
  if (t.kind === "safety_plan") return "/app/tools/safety-plan";
  if (t.kind === "calculator") return "/app/tools/calculators";
  return `/app/tools/scales/${t.slug}`;
}

export default async function ToolsHomePage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  let tools: ClinicalToolRow[] = [];
  let sessions: SessionRow[] = [];

  if (signedIn && supabase) {
    const [{ data: tRows }, { data: sRows }] = await Promise.all([
      supabase.from("clinical_tools").select("slug, kind, short_name, title, summary, licence_status, licence_holder").eq("is_active", true).order("sort_order"),
      supabase.from("scale_sessions").select("id, tool_slug, title, raw_score, max_score, severity_band, interpretation, assessed_at").order("assessed_at", { ascending: false }).limit(20),
    ]);
    tools = (tRows ?? []) as ClinicalToolRow[];
    sessions = (sRows ?? []) as SessionRow[];
  }

  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  return (
    <>
      <PageHeader
        eyebrow="Deterministic Instruments"
        title="Psychiatry Tools &amp; Calculators"
        description="Digital MSE, suicide safety planning, verified rating scales and unit-tested medical calculators. Every score comes from deterministic TypeScript equations, never generative AI."
      />
      <ToolTabs />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/app/tools/mse" className="rounded-2xl border border-border bg-surface p-4 hover:border-border-strong">
          <ClipboardList aria-hidden className="size-5 text-accent" />
          <p className="mt-2 text-sm font-semibold">Digital MSE</p>
          <p className="mt-0.5 text-xs text-muted">10-domain exam with explicit unassessed states</p>
        </Link>
        <Link href="/app/tools/safety-plan" className="rounded-2xl border border-border bg-surface p-4 hover:border-border-strong">
          <ShieldCheck aria-hidden className="size-5 text-accent" />
          <p className="mt-2 text-sm font-semibold">Suicide Safety Plan</p>
          <p className="mt-0.5 text-xs text-muted">Collaborative 6-step plan &amp; means restriction</p>
        </Link>
        <Link href="/app/tools/calculators" className="rounded-2xl border border-border bg-surface p-4 hover:border-border-strong">
          <Calculator aria-hidden className="size-5 text-accent" />
          <p className="mt-2 text-sm font-semibold">9 Medical Calculators</p>
          <p className="mt-0.5 text-xs text-muted">QTc, CKD-EPI, ABG, Anion Gap, Ca2+, Equivalents</p>
        </Link>
        <Link href="/app/tools/scales/ciwa-ar" className="rounded-2xl border border-border bg-surface p-4 hover:border-border-strong">
          <Wrench aria-hidden className="size-5 text-accent" />
          <p className="mt-2 text-sm font-semibold">Withdrawal &amp; Psychometry</p>
          <p className="mt-0.5 text-xs text-muted">CIWA-Ar, COWS, YMRS, MADRS, HAM-D, AIMS, BARS, SAS</p>
        </Link>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="text-base font-semibold">Registered instruments &amp; licence status</h2>
          <p className="mt-1 text-xs text-muted">
            Copyrighted scales (PANSS, MoCA, MMSE) display thresholds and external entry only without reproducing restricted items.
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {tools.map((t) => {
              const restricted = t.licence_status === "restricted_permission_required";
              return (
                <li key={t.slug}>
                  <Link
                    href={toolHref(t)}
                    className="group flex h-full flex-col justify-between rounded-xl border border-border p-4 hover:border-border-strong"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong">
                          {t.short_name}
                        </span>
                        {restricted ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--st-unknown-bg)] px-2 py-0.5 font-medium text-[var(--st-unknown)]">
                            <Lock aria-hidden className="size-3" />
                            Licensed entry
                          </span>
                        ) : (
                          <span className="text-muted capitalize">{t.licence_status.replace(/_/g, " ")}</span>
                        )}
                      </div>
                      <h3 className="mt-2 text-sm font-semibold group-hover:text-accent-strong">{t.title}</h3>
                      <p className="mt-1 text-xs text-muted">{t.summary}</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-accent-strong">
                      Open instrument
                      <ArrowRight aria-hidden className="size-3.5" />
                    </span>
                  </Link>
                </li>
              );
            })}
            {tools.length === 0 && (
              <li className="text-sm text-muted">Sign in to load registered instruments from Supabase.</li>
            )}
          </ul>
        </Card>

        <Card className="self-start">
          <h2 className="text-base font-semibold">Your saved assessments ({sessions.length})</h2>
          <p className="mt-1 text-xs text-muted">Private to you — never visible to platform admins.</p>
          <ul className="mt-4 space-y-2.5">
            {sessions.length === 0 ? (
              <li className="text-xs text-muted">No saved MSE, scale or calculator assessments yet.</li>
            ) : (
              sessions.map((s) => (
                <li key={s.id} className="rounded-xl border border-border p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] text-accent-strong uppercase">{s.tool_slug}</span>
                      <p className="mt-0.5 text-sm font-semibold">{s.title}</p>
                      {s.raw_score !== null && (
                        <p className="mt-0.5 font-medium">
                          Score: {s.raw_score}{s.max_score ? ` / ${s.max_score}` : ""}
                        </p>
                      )}
                      {s.severity_band && <p className="mt-0.5 text-muted">{s.severity_band}</p>}
                      <p className="mt-1 text-[11px] text-muted">{fmt.format(new Date(s.assessed_at))}</p>
                    </div>
                    <form action={deleteToolSessionAction}>
                      <input type="hidden" name="id" value={s.id} />
                      <button type="submit" aria-label={`Delete saved session ${s.title}`} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger">
                        <Trash2 aria-hidden className="size-4" />
                      </button>
                    </form>
                  </div>
                </li>
              ))
            )}
          </ul>
        </Card>
      </div>
    </>
  );
}
