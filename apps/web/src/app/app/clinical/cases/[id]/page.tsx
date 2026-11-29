import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page-header";
import { ClinicalTabs } from "@/components/clinical/clinical-tabs";
import { getViewer } from "@/lib/auth";
import { evaluateClinicalRules, type ClinicalFindingRecord } from "@/lib/clinical/rules";
import type { StructuredIntake } from "@/lib/clinical/shared";
import type { RegistryModelRow } from "@/lib/ai/schemas";
import { createClient } from "@/lib/supabase/server";
import {
  CaseSolverWorkspace,
  type AiRunRow,
  type CaseRow,
  type DifferentialRow,
  type DocumentRow,
  type FindingRow,
  type InvestigationRow,
  type PlanRow,
} from "./case-workspace";

export const metadata = { title: "Clinical · Case solver" };

export default async function ClinicalCaseDetailPage({ params }: PageProps<"/app/clinical/cases/[id]">) {
  const { id } = await params;
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) notFound();

  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || viewer?.mode !== "signed-in") notFound();

  const [caseRes, findingsRes, diffRes, invRes, planRes, docRes, modelsRes, runsRes, codingRes] = await Promise.all([
    supabase.from("clinical_cases").select("*").eq("id", parsed.data).maybeSingle(),
    supabase.from("case_findings").select("*").eq("case_id", parsed.data).order("created_at", { ascending: true }),
    supabase.from("case_differentials").select("*").eq("case_id", parsed.data).order("sort_order", { ascending: true }),
    supabase.from("case_investigations").select("*").eq("case_id", parsed.data).order("created_at", { ascending: true }),
    supabase.from("case_management_plans").select("*").eq("case_id", parsed.data).order("created_at", { ascending: true }),
    supabase.from("clinical_documents").select("*").eq("case_id", parsed.data).order("created_at", { ascending: false }),
    supabase
      .from("model_registry")
      .select("id, display_name, clinical_eval_status, is_default_for_clinical")
      .eq("is_enabled", true)
      .order("is_default_for_clinical", { ascending: false }),
    supabase
      .from("ai_runs")
      .select("id, workflow, risk_level, model_registry_id, status, redactions_applied, verified_citations, stripped_citations, created_at")
      .eq("case_id", parsed.data)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase.from("icd_coding_sessions").select("id, release_id, title").eq("case_id", parsed.data).order("created_at", { ascending: false }),
  ]);

  if (!caseRes.data) notFound();

  const caseData = caseRes.data as CaseRow;
  const findings = (findingsRes.data ?? []) as FindingRow[];
  const rules = evaluateClinicalRules({
    title: caseData.title,
    careSetting: caseData.care_setting,
    ageBand: caseData.age_band,
    chiefComplaint: caseData.chief_complaint,
    narrative: caseData.narrative,
    intake: (caseRes.data.structured_intake ?? {}) as Partial<StructuredIntake>,
    findings: findings as ClinicalFindingRecord[],
  });

  const ragQuery = [caseData.chief_complaint, ...rules.alerts.map((a) => a.pathwayTitle)].filter(Boolean).join(" ") || "psychiatry";
  const { data: ragRows } = await supabase.rpc("match_knowledge_chunks", {
    p_query: ragQuery.slice(0, 200),
    p_specialty: "psychiatry",
    p_limit: 5,
  });

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3">
        <Link href="/app/clinical" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text">
          <ChevronLeft aria-hidden className="size-4" />
          All clinical cases
        </Link>
      </nav>

      <PageHeader
        eyebrow="Psychiatry Case Solver"
        title="Clinical reasoning workspace"
        description="Deterministic safety rules, explicit 5-state findings, differential reasoning, WHO ICD-11 mapping and editable draft notes."
      />
      <ClinicalTabs />

      <CaseSolverWorkspace
        caseData={caseData}
        findings={findings}
        differentials={(diffRes.data ?? []) as DifferentialRow[]}
        investigations={(invRes.data ?? []) as InvestigationRow[]}
        plans={(planRes.data ?? []) as PlanRow[]}
        documents={(docRes.data ?? []) as DocumentRow[]}
        rules={rules}
        models={(modelsRes.data ?? []) as Pick<RegistryModelRow, "id" | "display_name" | "clinical_eval_status" | "is_default_for_clinical">[]}
        recentRuns={(runsRes.data ?? []) as AiRunRow[]}
        codingSessions={(codingRes.data ?? []) as Array<{ id: string; release_id: string; title: string }>}
        ragChunks={(ragRows ?? []) as Array<{ id: string; source_title: string; publisher: string; licence: string; chunk_text: string }>}
      />
    </>
  );
}
