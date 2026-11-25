// Private, per-user area: always render per request and never prerender or cache (brief 4.1).
export const dynamic = "force-dynamic";

import { AppShell } from "@/components/shell/app-shell";
import { requireViewer } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const viewer = await requireViewer();
  // Show the Admin link to admin roles; the admin area itself asks for the authenticator code (aal2).
  const showAdmin = viewer.mode === "signed-in" && viewer.roles.some((r) => r === "platform_admin" || r === "organization_admin");
  return <AppShell viewer={viewer} showAdmin={showAdmin}>{children}</AppShell>;
}
