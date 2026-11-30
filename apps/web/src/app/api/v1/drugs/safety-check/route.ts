import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { evaluateRegimenSafety, type DrugInteractionRule, type DrugMonographSummary } from "@/lib/drugs/safety";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const checkSchema = z.object({
  regimen: z
    .array(
      z.object({
        slug: z.string().regex(/^[a-z0-9-]+$/),
        dailyMg: z.number().positive().max(20000).nullable().optional(),
      }),
    )
    .min(1, "Select at least one medication.")
    .max(12),
  context: z
    .object({
      crClLt30: z.boolean().optional(),
      hepaticImpairment: z.boolean().optional(),
      pregnancyOrChildbearing: z.boolean().optional(),
      elderly: z.boolean().optional(),
      baselineQtcMs: z.number().min(200).max(800).nullable().optional(),
    })
    .optional()
    .default({}),
});

export async function POST(request: NextRequest) {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const limited = enforceApiRateLimit(request, API_RATE_LIMITS.drugSafetyCheck, viewer.id);
  if (!limited.ok) return limited.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return apiError("validation_error", "Invalid JSON body.", 400);
  }

  const parsed = checkSchema.safeParse(raw);
  if (!parsed.success) {
    return apiError("validation_error", parsed.error.issues[0].message, 400);
  }

  const slugs = Array.from(new Set(parsed.data.regimen.map((r) => r.slug)));
  const [{ data: drugRows }, { data: doseRows }, { data: interactionRows }] = await Promise.all([
    supabase
      .from("drugs")
      .select("id, slug, generic_name, category, drug_class, qt_risk, serotonergic_risk, anticholinergic_burden")
      .in("slug", slugs)
      .eq("status", "published"),
    supabase.from("drug_doses").select("drug_id, max_daily_mg_numeric, max_daily_dose").order("sort_order"),
    supabase.from("drug_interactions").select("*"),
  ]);

  const doseMap = new Map<string, { maxMg: number | null; maxLabel: string | null }>();
  for (const d of doseRows ?? []) {
    if (!doseMap.has(d.drug_id)) {
      doseMap.set(d.drug_id, { maxMg: d.max_daily_mg_numeric, maxLabel: d.max_daily_dose });
    }
  }

  const drugBySlug = new Map<string, DrugMonographSummary>();
  for (const r of drugRows ?? []) {
    const dm = doseMap.get(r.id);
    drugBySlug.set(r.slug, {
      id: r.id,
      slug: r.slug,
      generic_name: r.generic_name,
      category: r.category,
      drug_class: r.drug_class,
      qt_risk: r.qt_risk,
      serotonergic_risk: r.serotonergic_risk,
      anticholinergic_burden: r.anticholinergic_burden,
      max_daily_mg_numeric: dm?.maxMg ?? null,
      max_daily_dose_label: dm?.maxLabel ?? null,
    });
  }

  const selectedEntries = parsed.data.regimen
    .map((item) => {
      const drug = drugBySlug.get(item.slug);
      return drug ? { drug, plannedDailyMg: item.dailyMg ?? null } : null;
    })
    .filter((x): x is { drug: DrugMonographSummary; plannedDailyMg: number | null } => Boolean(x));

  if (selectedEntries.length === 0) {
    return apiError("not_found", "No matching published monographs found.", 404);
  }

  const report = evaluateRegimenSafety({
    selectedEntries,
    interactions: (interactionRows ?? []) as DrugInteractionRule[],
    context: parsed.data.context,
  });

  return apiOk(report);
}
