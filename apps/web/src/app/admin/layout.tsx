// Private, per-user area: always render per request and never prerender or cache (brief 4.1).
export const dynamic = "force-dynamic";

import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { getViewer, hasPermission, hasVerifiedFactor, PRIVILEGED_ROLES } from "@/lib/auth";
import { AdminTabs } from "./tabs";

/** Admin and editorial studio are gated on the server; unauthorized users get 404. */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in") notFound();
  // Privileged roles first need an authenticator code in this session (aal2).
  if (viewer.roles.some((r) => PRIVILEGED_ROLES.includes(r)) && viewer.aal !== "aal2") {
    redirect((await hasVerifiedFactor()) ? "/auth/mfa?next=/admin" : "/app/settings/security?required=1");
  }

  const [canAdminAccess, canAudit, canManageRoles, canManageAi, canEdit, canApprove] = await Promise.all([
    hasPermission("admin.access"),
    hasPermission("audit.read_all"),
    hasPermission("roles.manage"),
    hasPermission("ai.manage"),
    hasPermission("content.edit"),
    hasPermission("content.approve"),
  ]);
  const canEditContent = canEdit || canApprove;
  if (!canAdminAccess && !canEditContent) notFound();

  return (
    <AppShell viewer={viewer} showAdmin>
      <PageHeader
        eyebrow="Governance & Editorial"
        title="Platform administration"
        description="MFA-verified (aal2) workspace for audit events, editorial topics & pathways, roles, DPDP requests and AI governance."
      />
      <AdminTabs
        canAudit={canAudit || canAdminAccess}
        canManageRoles={canManageRoles}
        canManageAi={canManageAi}
        canEditContent={canEditContent}
        canRunEval={canManageAi || canApprove}
      />
      <div className="mt-6">{children}</div>
    </AppShell>
  );
}
