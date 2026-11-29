import { PageHeader } from "@/components/ui/page-header";
import { IcdTabs } from "@/components/icd/icd-tabs";
import { IcdSourceNote } from "@/components/icd/source-note";
import { CodingToolWidget } from "@/components/icd/coding-tool-widget";
import type { CodingSessionSummary } from "@/components/icd/save-to-session";
import { ICD_RELEASE, ICD_SOURCE } from "@/lib/icd/client";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "ICD-11 · Embedded Coding Tool" };

export default async function IcdCodingToolPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const canSave = viewer?.mode === "signed-in" && Boolean(supabase);

  let sessions: CodingSessionSummary[] = [];
  if (canSave && supabase) {
    const { data } = await supabase
      .from("icd_coding_sessions")
      .select("id, title, release_id")
      .order("updated_at", { ascending: false })
      .limit(30);
    sessions = (data ?? []) as CodingSessionSummary[];
  }

  return (
    <>
      <PageHeader
        eyebrow={`WHO ICD-11 · release ${ICD_RELEASE}`}
        title="Embedded Coding Tool"
        description="Interactive WHO ICD-11 coding widget with postcoordination guidance and session saving."
      />
      <IcdTabs />
      <CodingToolWidget
        defaultRelease={ICD_RELEASE}
        sessions={sessions}
        sourceKind={ICD_SOURCE}
        canSave={canSave}
      />
      <IcdSourceNote release={ICD_RELEASE} source={ICD_SOURCE} />
    </>
  );
}
