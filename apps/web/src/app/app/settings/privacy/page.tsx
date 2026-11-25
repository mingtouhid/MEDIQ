import Link from "next/link";
import { Download } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { buttonClass } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { ErasureForm } from "./erasure-form";

export const metadata = { title: "Privacy & data" };

type Req = { id: string; kind: string; status: string; created_at: string };

export default async function PrivacyPage() {
  const viewer = await getViewer();
  const signedIn = viewer?.mode === "signed-in";
  const supabase = await createClient();
  let requests: Req[] = [];
  if (supabase && signedIn) {
    const { data } = await supabase.from("data_requests").select("id, kind, status, created_at").order("created_at", { ascending: false }).limit(20);
    requests = data ?? [];
  }
  const openErasure = requests.find((r) => r.kind === "erasure" && (r.status === "received" || r.status === "in_progress"));
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <h2 className="text-base font-semibold">Download your data</h2>
        <p className="mt-1 text-sm text-muted">A file with your profile, roles, consents, notes, bookmarks and account activity.</p>
        {signedIn
          ? <a href="/api/v1/me/export" className={buttonClass("secondary", "mt-4")}><Download aria-hidden className="size-4" /> Download my data (JSON)</a>
          : <p className="mt-4 text-sm text-muted">Sign in to download your data.</p>}
        <p className="mt-4 text-xs text-muted">Read how MEDIQ uses your data in the <Link className="underline" href="/privacy">privacy notice</Link>.</p>
      </Card>
      <Card>
        <h2 className="text-base font-semibold">Delete your account</h2>
        <p className="mt-1 text-sm text-muted">Deletes your account, profile, notes and bookmarks. Security logs required by law may be kept for a limited time.</p>
        <div className="mt-4">
          {openErasure
            ? <p role="status" className="text-sm text-accent-strong">Deletion requested on {fmt.format(new Date(openErasure.created_at))}. We will confirm by email when it is done.</p>
            : <ErasureForm disabled={!signedIn} />}
        </div>
      </Card>
      {requests.length > 0 && (
        <Card className="xl:col-span-2">
          <h2 className="text-base font-semibold">Your requests</h2>
          <ul className="mt-3 divide-y divide-border text-sm">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span>{r.kind === "erasure" ? "Account deletion" : "Data download"}</span>
                <span className="text-muted">{r.status.replace("_", " ")} · {fmt.format(new Date(r.created_at))}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
