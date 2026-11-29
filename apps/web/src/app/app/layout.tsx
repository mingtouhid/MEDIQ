// Private, per-user area: always render per request and never prerender or cache (brief 4.1).
export const dynamic = "force-dynamic";

import { AppShell } from "@/components/shell/app-shell";
import { PRIVILEGED_ROLES, requireViewer } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const viewer = await requireViewer();
  // Show Admin/Editorial link to privileged roles; the admin area checks MFA (aal2).
  const showAdmin = viewer.mode === "signed-in" && viewer.roles.some((r) => PRIVILEGED_ROLES.includes(r));
  return <AppShell viewer={viewer} showAdmin={showAdmin}>{children}</AppShell>;
}
