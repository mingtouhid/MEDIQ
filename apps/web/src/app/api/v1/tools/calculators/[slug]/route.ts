import type { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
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
} from "@/lib/tools/calculators";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in") {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return apiError("validation_error", "Invalid JSON payload.", 400);
  }

  const { slug } = await context.params;
  try {
    switch (slug) {
      case "bmi":
        return apiOk(calculateBmi(Number(body.weightKg), Number(body.heightCm)));
      case "renal":
        return apiOk(
          calculateRenalFunction({
            ageYears: Number(body.ageYears),
            sex: body.sex === "female" ? "female" : "male",
            serumCreatinineMgDl: Number(body.serumCreatinineMgDl),
            weightKg: Number(body.weightKg),
          }),
        );
      case "dose-adjustment":
        return apiOk(
          calculateDrugDoseAdjustment({
            agent: (body.agent as "lithium") ?? "lithium",
            crClMlMin: Number(body.crClMlMin),
            hepaticImpairment: (body.hepaticImpairment as "none") ?? "none",
          }),
        );
      case "corrected-calcium":
        return apiOk(calculateCorrectedCalcium(Number(body.totalCalciumMgDl), Number(body.albuminGDl)));
      case "anion-gap":
        return apiOk(
          calculateAnionGap({
            sodium: Number(body.sodium),
            chloride: Number(body.chloride),
            bicarbonate: Number(body.bicarbonate),
            albuminGDl: typeof body.albuminGDl === "number" ? body.albuminGDl : undefined,
          }),
        );
      case "abg":
        return apiOk(interpretAbg({ ph: Number(body.ph), paco2MmHg: Number(body.paco2MmHg), hco3MmolL: Number(body.hco3MmolL) }));
      case "qtc":
        return apiOk(
          calculateQtc({
            qtMs: Number(body.qtMs),
            heartRateBpm: Number(body.heartRateBpm),
            sex: body.sex === "female" ? "female" : "male",
          }),
        );
      case "electrolytes":
        return apiOk(
          interpretElectrolytes({
            sodium: Number(body.sodium),
            potassium: Number(body.potassium),
            magnesiumMgDl: Number(body.magnesiumMgDl),
          }),
        );
      case "equivalents":
        return apiOk(
          calculateDoseEquivalents({
            mode: body.mode === "benzodiazepine_diazepam" ? "benzodiazepine_diazepam" : "antipsychotic_cpz",
            agent: String(body.agent ?? "haloperidol"),
            dailyMg: Number(body.dailyMg),
          }),
        );
      default:
        return apiError("not_found", "Unknown calculator.", 404);
    }
  } catch (err) {
    return apiError("validation_error", err instanceof Error ? err.message : "Invalid input.", 400);
  }
}
