import { PageHeader, Card } from "@/components/ui/page-header";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  let profile: Record<string, unknown> | null = null;
  if (supabase && viewer?.mode === "signed-in") {
    const { data } = await supabase.from("profiles").select("display_name, specialty, training_year, institution, preferred_language, interests").eq("id", viewer.id).maybeSingle();
    profile = data;
  }
  const rows: [string, string][] = viewer?.mode === "signed-in"
    ? [
        ["Name", String(profile?.display_name ?? viewer.displayName)],
        ["Email", viewer.email ?? "—"],
        ["Roles", viewer.roles.join(", ") || "—"],
        ["Specialty", String(profile?.specialty ?? "psychiatry")],
        ["Training year", profile?.training_year ? `Year ${profile.training_year}` : "Not given"],
        ["Institution", String(profile?.institution ?? "Not given")],
        ["Interests", Array.isArray(profile?.interests) && profile.interests.length ? (profile.interests as string[]).join(", ") : "None chosen"],
        ["Multi-factor authentication", viewer.aal === "aal2" ? "Active for this session" : "Not active for this session"],
      ]
    : [["Mode", "Preview (no account)"]];

  return (
    <>
      <PageHeader eyebrow="Settings" title="Profile" description="Choosing a role does not verify professional registration." />
      <Card className="max-w-3xl">
        <dl className="divide-y divide-border">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-3 sm:grid-cols-[200px_1fr] sm:gap-4">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="text-sm font-medium break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </>
  );
}
