import { PageHeader } from "@/components/ui/page-header";
import { ToolTabs } from "@/components/tools/tool-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CalculatorWorkbench } from "./calculator-workbench";

export const metadata = { title: "Tools · Medical calculators" };

export default async function CalculatorsPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);
  let cases: Array<{ id: string; title: string }> = [];

  if (signedIn && supabase) {
    const { data } = await supabase.from("clinical_cases").select("id, title").order("updated_at", { ascending: false }).limit(25);
    cases = (data ?? []) as Array<{ id: string; title: string }>;
  }

  return (
    <>
      <PageHeader
        eyebrow="Deterministic Calculations"
        title="Psychiatric medical calculators"
        description="Unit-tested equations for ECG/QTc, renal eGFR/CrCl, organ dose adjustments, BMI, corrected calcium, anion gap, ABG, electrolytes and dose equivalents."
      />
      <ToolTabs />
      <CalculatorWorkbench cases={cases} signedIn={signedIn} />
    </>
  );
}
