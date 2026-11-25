// Private, per-user area: always render per request and never prerender or cache (brief 4.1).
export const dynamic = "force-dynamic";

import { AppShell } from "@/components/shell/app-shell";
import { requireViewer, hasPermission } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const viewer = await requireViewer();
  const showAdmin = viewer.mode === "signed-in" ? await hasPermission("admin.access") : false;
  return <AppShell viewer={viewer} showAdmin={showAdmin}>{children}</AppShell>;
}
