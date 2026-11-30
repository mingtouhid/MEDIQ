import { PageHeader, Card } from "@/components/ui/page-header";
import { ToolTabs } from "@/components/tools/tool-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DigitalMseForm } from "./mse-form";

export const metadata = { title: "Tools · Digital MSE" };

export default async function DigitalMsePage() {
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
        eyebrow="Psychiatry MSE"
        title="Digital Mental Status Examination"
        description="Structured 10-domain psychiatric examination where unassessed domains remain explicitly Not assessed."
      />
      <ToolTabs />
      {!signedIn && (
        <Card className="mb-4 text-sm text-muted">Sign in to save MSE records to your private account or attach them to cases.</Card>
      )}
      <DigitalMseForm cases={cases} signedIn={signedIn} />
    </>
  );
}
