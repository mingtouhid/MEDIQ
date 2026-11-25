import { Card } from "@/components/ui/page-header";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./form";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  let profile = { display_name: "Preview user", institution: null as string | null, training_year: null as number | null, interests: [] as string[] };
  if (supabase && viewer?.mode === "signed-in") {
    const { data } = await supabase.from("profiles").select("display_name, institution, training_year, interests").eq("id", viewer.id).maybeSingle();
    if (data) profile = { display_name: data.display_name ?? viewer.displayName, institution: data.institution, training_year: data.training_year, interests: data.interests ?? [] };
  }
  const signedIn = viewer?.mode === "signed-in";
  const roles = signedIn ? viewer.roles : [];

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Card>
        <h2 className="mb-5 text-base font-semibold">Your details</h2>
        <ProfileForm profile={profile} isResident={roles.includes("resident") || !signedIn} disabled={!signedIn} />
      </Card>
      <Card className="self-start">
        <h2 className="text-base font-semibold">Account</h2>
        <dl className="mt-3 space-y-3 text-sm">
          <div><dt className="text-muted">Email</dt><dd className="font-medium break-all">{signedIn ? viewer.email : "—"}</dd></div>
          <div><dt className="text-muted">Roles</dt><dd className="font-medium">{roles.length ? roles.map((r) => r.replace("_", " ")).join(", ") : "—"}</dd></div>
          <div><dt className="text-muted">Specialty</dt><dd className="font-medium">Psychiatry</dd></div>
        </dl>
        <p className="mt-4 text-xs text-muted">Choosing a role does not verify professional registration. Editor and admin roles are granted by an administrator.</p>
      </Card>
    </div>
  );
}
