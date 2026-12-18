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

  const sessions: VivaSessionItem[] = [];
  const turnsBySession: Record<string, VivaTurnItem[]> = {};

  if (signedIn && supabase) {
    const { data: sRows } = await supabase
      .from("viva_sessions")
      .select("*, viva_turns(*)")
      .order("started_at", { ascending: false })
      .limit(20);

    for (const row of (sRows ?? []) as Array<VivaSessionItem & { viva_turns?: VivaTurnItem[] }>) {
      const { viva_turns: turns, ...session } = row;
      sessions.push(session);
      if (turns && turns.length > 0) {
        turnsBySession[session.id] = turns.slice().sort((a, b) => a.turn_index - b.turn_index);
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
