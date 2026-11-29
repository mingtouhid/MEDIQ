import { notFound } from "next/navigation";
import { Card } from "@/components/ui/page-header";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { RoleToggleRow } from "./role-controls";

export const metadata = { title: "Admin · Users & roles" };

type ProfileRow = {
  id: string;
  display_name: string | null;
  specialty: string;
  institution: string | null;
  onboarded_at: string | null;
};

type RoleRow = {
  user_id: string;
  role_key: string;
};

export default async function AdminUsersPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in" || !(await hasPermission("roles.manage"))) notFound();

  const supabase = await createClient();
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase!.from("profiles").select("id, display_name, specialty, institution, onboarded_at").order("created_at", { ascending: false }).limit(100),
    supabase!.from("user_roles").select("user_id, role_key"),
  ]);

  const roleMap = new Map<string, string[]>();
  for (const r of (roles ?? []) as RoleRow[]) {
    const list = roleMap.get(r.user_id) ?? [];
    list.push(r.role_key);
    roleMap.set(r.user_id, list);
  }

  const rows = (profiles ?? []) as ProfileRow[];

  return (
    <Card className="overflow-x-auto p-0 sm:p-0">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold">Users &amp; roles</h2>
        <p className="mt-0.5 text-xs text-muted">
          Grant or revoke roles (audited). Privileged roles require the user to verify with an authenticator app (aal2).
        </p>
      </div>
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-b border-border text-xs text-muted">
          <tr>
            <th className="px-5 py-3 font-medium">Clinician</th>
            <th className="px-5 py-3 font-medium">Institution / Specialty</th>
            <th className="px-5 py-3 font-medium">Status</th>
            <th className="px-5 py-3 font-medium">Roles (click to toggle)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((p) => (
            <tr key={p.id} className="align-top">
              <td className="px-5 py-3.5">
                <p className="font-medium">{p.display_name || "Pending onboarding"}</p>
                <p className="font-mono text-[11px] text-muted">{p.id.slice(0, 8)}…</p>
              </td>
              <td className="px-5 py-3.5 text-muted">
                <p className="capitalize">{p.specialty}</p>
                {p.institution && <p className="text-xs">{p.institution}</p>}
              </td>
              <td className="px-5 py-3.5 text-xs">
                {p.onboarded_at ? (
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong">Onboarded</span>
                ) : (
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-muted">Incomplete</span>
                )}
              </td>
              <td className="px-5 py-3.5">
                <RoleToggleRow userId={p.id} assignedRoles={roleMap.get(p.id) ?? []} isSelf={p.id === viewer.id} />
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={4} className="px-5 py-8 text-center text-muted">No users found.</td></tr>
          )}
        </tbody>
      </table>
    </Card>
  );
}
