import { PageHeader, Card } from "@/components/ui/page-header";
import { ClinicalTabs } from "@/components/clinical/clinical-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CaseIntakeForm } from "./intake-form";

export const metadata = { title: "Clinical · New case intake" };

export default async function NewClinicalCasePage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  let requireConfirmReminder = true;
  if (signedIn && supabase) {
    const { data } = await supabase
      .from("user_preferences")
      .select("confirm_before_ai")
      .eq("user_id", viewer.id)
      .maybeSingle();
    if (data && typeof data.confirm_before_ai === "boolean") {
      requireConfirmReminder = data.confirm_before_ai;
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Psychiatry Case Intake"
        title="New anonymised clinical case"
        description="Combine free-text history with structured MSE, exposures, medical screen and explicit finding states."
      />
      <ClinicalTabs />
      {!signedIn && (
        <Card className="mb-6 text-sm text-muted">
          Preview mode is active. Sign in with a connected Supabase project to persist cases and run clinical workflows.
        </Card>
      )}
      <CaseIntakeForm disabled={!signedIn} requireConfirmReminder={requireConfirmReminder} />
    </>
  );
}
