import { Card } from "@/components/ui/page-header";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PreferencesForm, type UserPreferences } from "./form";

export const metadata = { title: "Preferences" };

export default async function PreferencesPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in";

  let prefs: UserPreferences = {
    default_knowledge_mode: "clinical",
    compact_density: false,
    confirm_before_ai: true,
  };

  if (supabase && signedIn) {
    const { data } = await supabase
      .from("user_preferences")
      .select("default_knowledge_mode, compact_density, confirm_before_ai")
      .eq("user_id", viewer.id)
      .maybeSingle();
    if (data) {
      prefs = {
        default_knowledge_mode: data.default_knowledge_mode === "academic" ? "academic" : "clinical",
        compact_density: Boolean(data.compact_density),
        confirm_before_ai: Boolean(data.confirm_before_ai),
      };
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card>
        <h2 className="mb-5 text-base font-semibold">Workspace &amp; learning preferences</h2>
        <PreferencesForm prefs={prefs} disabled={!signedIn} />
      </Card>
      <Card className="self-start">
        <h2 className="text-base font-semibold">Regional defaults</h2>
        <dl className="mt-3 space-y-3 text-sm">
          <div><dt className="text-muted">Primary specialty</dt><dd className="font-medium">Psychiatry</dd></div>
          <div><dt className="text-muted">Language</dt><dd className="font-medium">English</dd></div>
          <div><dt className="text-muted">Time display</dt><dd className="font-medium">IST (Asia/Kolkata)</dd></div>
        </dl>
        <p className="mt-4 text-xs text-muted">Appearance (Light, Dark, System) is available from your account menu at any time.</p>
      </Card>
    </div>
  );
}
