import { PageHeader, Card } from "@/components/ui/page-header";
import { ToolTabs } from "@/components/tools/tool-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SafetyPlanForm } from "./safety-plan-form";

export const metadata = { title: "Tools · Suicide safety plan" };

export default async function SuicideSafetyPlanPage() {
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
        eyebrow="Emergency Risk Planning"
        title="Suicide assessment &amp; safety planning"
        description="Structured 6-step collaborative safety plan and clinical risk formulation."
      />
      <ToolTabs />
      {!signedIn && (
        <Card className="mb-4 text-sm text-muted">Sign in to persist anonymised safety plans to your Tools workspace.</Card>
      )}
      <SafetyPlanForm cases={cases} signedIn={signedIn} />
    </>
  );
}
