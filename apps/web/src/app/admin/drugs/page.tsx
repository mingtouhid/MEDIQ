import { notFound } from "next/navigation";
import { Card } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { getViewer, hasPermission } from "@/lib/auth";
import { DRUG_CATEGORY_LABELS } from "@/lib/drugs/categories";
import { createClient } from "@/lib/supabase/server";
import { reviewDrugMonographAction } from "./actions";

export const metadata = { title: "Admin · Drug monographs" };

export default async function AdminDrugsPage() {
  const viewer = await getViewer();
  const [canEdit, canApprove] = await Promise.all([hasPermission("content.edit"), hasPermission("content.approve")]);
  if (!viewer || viewer.mode !== "signed-in" || (!canEdit && !canApprove)) notFound();

  const supabase = await createClient();
  const { data: drugs } = await supabase!
    .from("drugs")
    .select("id, slug, generic_name, category, drug_class, status, current_version, next_review_at")
    .order("category")
    .order("generic_name");

  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-base font-semibold">Psychiatry Pharmacology Editorial Governance</h2>
        <p className="mt-1 text-xs text-muted">
          Monographs follow 6-monthly review intervals and require cited regulatory references prior to publication (`editor_review_drug`, MFA aal2).
        </p>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {(drugs ?? []).map((d) => (
          <Card key={d.id} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-medium text-accent-strong">
                {DRUG_CATEGORY_LABELS[d.category] ?? d.category}
              </span>
              <span className="capitalize text-muted">{d.status} · v{d.current_version}</span>
            </div>
            <h3 className="text-base font-semibold">{d.generic_name}</h3>
            <p className="text-xs text-muted">{d.drug_class}</p>
            <p className="text-xs text-muted">
              Next 6-month review: {d.next_review_at ? fmt.format(new Date(d.next_review_at)) : "Unscheduled"}
            </p>
            {canApprove && (
              <form action={reviewDrugMonographAction} className="flex items-center gap-2 pt-2">
                <input type="hidden" name="drugId" value={d.id} />
                <select name="status" defaultValue={d.status} className="h-9 flex-1 rounded-lg border border-border bg-surface px-2 text-xs">
                  <option value="published">Published (verified 6m schedule)</option>
                  <option value="approved">Approved</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
                <Button type="submit" variant="secondary" className="min-h-9 px-3 text-xs">Save review</Button>
              </form>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
