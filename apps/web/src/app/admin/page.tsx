import { redirect } from "next/navigation";
import { Card } from "@/components/ui/page-header";
import { hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Admin · Audit log" };

export default async function AdminPage() {
  const [canAudit, canEdit] = await Promise.all([hasPermission("admin.access"), hasPermission("content.edit")]);
  if (!canAudit && canEdit) redirect("/admin/content");
  const supabase = await createClient();
  const { data: events } = (await supabase?.from("audit_events").select("id, occurred_at, action, resource_type").order("occurred_at", { ascending: false }).limit(50)) ?? { data: [] };
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata" });
  return (
    <Card className="overflow-x-auto p-0 sm:p-0">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold">Recent audit events</h2>
        <p className="mt-0.5 text-xs text-muted">Append-only security and governance events (clinical content is never logged).</p>
      </div>
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b border-border text-xs text-muted">
          <tr><th className="px-5 py-3 font-medium">Time (IST)</th><th className="px-5 py-3 font-medium">Action</th><th className="px-5 py-3 font-medium">Resource</th></tr>
        </thead>
        <tbody className="divide-y divide-border">
          {(events ?? []).map((e) => (
            <tr key={e.id}><td className="px-5 py-3 whitespace-nowrap">{fmt.format(new Date(e.occurred_at))}</td><td className="px-5 py-3">{e.action}</td><td className="px-5 py-3 text-muted">{e.resource_type}</td></tr>
          ))}
          {(!events || events.length === 0) && <tr><td colSpan={3} className="px-5 py-8 text-center text-muted">No events yet.</td></tr>}
        </tbody>
      </table>
    </Card>
  );
}
