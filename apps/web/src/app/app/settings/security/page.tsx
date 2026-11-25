import { Card } from "@/components/ui/page-header";
import { MfaSetup } from "./mfa-setup";
import { getViewer, PRIVILEGED_ROLES } from "@/lib/auth";

export const metadata = { title: "Security" };

export default async function SecurityPage({ searchParams }: PageProps<"/app/settings/security">) {
  const viewer = await getViewer();
  const { required } = await searchParams;
  const privileged = viewer?.mode === "signed-in" && viewer.roles.some((r) => PRIVILEGED_ROLES.includes(r));
  return (
    <Card className="max-w-3xl">
      <h2 className="text-base font-semibold">Two-step sign-in</h2>
      <p className="mt-1 mb-5 text-sm text-muted">
        {privileged ? "Required for your role." : "Recommended. Adds a code from your phone when you sign in."}
      </p>
      <MfaSetup required={privileged || required === "1"} />
    </Card>
  );
}
