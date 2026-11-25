// Private, per-user area: always render per request and never prerender or cache (brief 4.1).
export const dynamic = "force-dynamic";

import { notFound } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getViewer, hasPermission } from "@/lib/auth";

/** Admin is gated on the server; non-admins get a 404 so the area is not even advertised. */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in") notFound();
  if (!(await hasPermission("admin.access"))) notFound();
  return <AppShell viewer={viewer} showAdmin>{children}</AppShell>;
}
