import { notFound } from "next/navigation";
import { Card } from "@/components/ui/page-header";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { RequestStatusControls } from "./request-controls";

export const metadata = { title: "Admin · Data requests" };

type DataRequestRow = {
  id: string;
  user_id: string;
  kind: "export" | "erasure";
  status: "received" | "in_progress" | "completed" | "rejected";
  reason: string | null;
  created_at: string;
  resolved_at: string | null;
};

export default async function AdminRequestsPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in" || !(await hasPermission("roles.manage"))) notFound();

  const supabase = await createClient();
  const [{ data: requests }, { data: profiles }] = await Promise.all([
    supabase!.from("data_requests").select("id, user_id, kind, status, reason, created_at, resolved_at").order("created_at", { ascending: false }).limit(100),
    supabase!.from("profiles").select("id, display_name"),
  ]);

  const names = new Map<string, string>();
  for (const p of profiles ?? []) names.set(p.id, p.display_name || p.id.slice(0, 8));

  const rows = (requests ?? []) as DataRequestRow[];
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  return (
    <Card className="overflow-x-auto p-0 sm:p-0">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold">DPDP data requests</h2>
        <p className="mt-0.5 text-xs text-muted">Access/export logs and account erasure queue. Every transition is audited.</p>
      </div>
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-b border-border text-xs text-muted">
          <tr>
            <th className="px-5 py-3 font-medium">Requested (IST)</th>
            <th className="px-5 py-3 font-medium">User</th>
            <th className="px-5 py-3 font-medium">Kind</th>
            <th className="px-5 py-3 font-medium">Reason</th>
            <th className="px-5 py-3 font-medium">Status / Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="px-5 py-3.5 whitespace-nowrap">{fmt.format(new Date(r.created_at))}</td>
              <td className="px-5 py-3.5">{names.get(r.user_id) ?? r.user_id.slice(0, 8)}</td>
              <td className="px-5 py-3.5 capitalize">{r.kind}</td>
              <td className="px-5 py-3.5 text-muted">{r.reason ?? "—"}</td>
              <td className="px-5 py-3.5">
                <RequestStatusControls requestId={r.id} status={r.status} />
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={5} className="px-5 py-8 text-center text-muted">No data requests yet.</td></tr>
          )}
        </tbody>
      </table>
    </Card>
  );
}
