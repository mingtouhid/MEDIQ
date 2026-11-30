import { PageHeader, Card } from "@/components/ui/page-header";
import { LearnTabs } from "@/components/learn/learn-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { VivaSimulatorWorkspace, type VivaSessionItem, type VivaTurnItem } from "./viva-workspace";

export const metadata = { title: "Learn · Viva & OSCE simulator" };

export default async function LearnVivaPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  let sessions: VivaSessionItem[] = [];
  const turnsBySession: Record<string, VivaTurnItem[]> = {};

  if (signedIn && supabase) {
    const { data: sRows } = await supabase
      .from("viva_sessions")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(20);
    sessions = (sRows ?? []) as VivaSessionItem[];

    if (sessions.length > 0) {
      const { data: tRows } = await supabase
        .from("viva_turns")
        .select("*")
        .in("session_id", sessions.map((s) => s.id))
        .order("turn_index", { ascending: true });
      for (const turn of (tRows ?? []) as VivaTurnItem[]) {
        turnsBySession[turn.session_id] = turnsBySession[turn.session_id] ?? [];
        turnsBySession[turn.session_id].push(turn);
      }
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Adaptive Examiner"
        title="Viva, Short/Long Case &amp; OSCE Simulator"
        description="Structured 7-dimension clinical examination practice routed through mediq-intelligence."
      />
      <LearnTabs />
      {!signedIn && (
        <Card className="mb-4 text-sm text-muted">Sign in to run interactive Viva and OSCE stations.</Card>
      )}
      <VivaSimulatorWorkspace initialSessions={sessions} initialTurnsBySession={turnsBySession} signedIn={signedIn} />
    </>
  );
}
