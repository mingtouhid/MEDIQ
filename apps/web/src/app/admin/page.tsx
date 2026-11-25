import { PageHeader, Card } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: events } = (await supabase?.from("audit_events").select("id, occurred_at, action, resource_type").order("occurred_at", { ascending: false }).limit(50)) ?? { data: [] };
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata" });
  return (
    <>
      <PageHeader eyebrow="Administration" title="Audit log" description="Recent privileged and account events. Append-only." />
      <Card className="overflow-x-auto p-0 sm:p-0">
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
    </>
  );
}
