import { PageHeader, Card } from "@/components/ui/page-header";
import { DrugTabs } from "@/components/drugs/drug-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MedicationSafetyChecker } from "./safety-checker";

export const metadata = { title: "Drugs · Medication safety engine" };

export default async function DrugSafetyCheckerPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  let drugs: Array<{ slug: string; generic_name: string; category: string }> = [];

  if (supabase && viewer?.mode === "signed-in") {
    const { data } = await supabase
      .from("drugs")
      .select("slug, generic_name, category")
      .eq("status", "published")
      .order("generic_name");
    drugs = (data ?? []) as Array<{ slug: string; generic_name: string; category: string }>;
  }

  return (
    <>
      <PageHeader
        eyebrow="Layer 1 Medication Safety"
        title="Rule-based interaction &amp; monitoring check"
        description="Screens curated drug interactions, duplicate therapy, QTc prolongation stack, serotonergic burden, ACB score and organ limits deterministically."
      />
      <DrugTabs />
      {drugs.length === 0 ? (
        <Card className="text-sm text-muted">Sign in with a connected Supabase project to run medication safety checks against published monographs.</Card>
      ) : (
        <MedicationSafetyChecker drugs={drugs} />
      )}
    </>
  );
}
