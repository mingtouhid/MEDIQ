import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ShieldAlert, ShieldCheck } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { DrugTabs } from "@/components/drugs/drug-tabs";
import { BookmarkButton } from "@/components/workspace/bookmark-button";
import { getViewer } from "@/lib/auth";
import { DRUG_CATEGORY_LABELS } from "@/lib/drugs/categories";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/app/drugs/[slug]">) {
  const { slug } = await params;
  return { title: `Drugs · ${slug}` };
}

export default async function DrugMonographPage({ params }: PageProps<"/app/drugs/[slug]">) {
  const { slug } = await params;
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || viewer?.mode !== "signed-in") notFound();

  const [{ data: drug }, ixRes, bmRes] = await Promise.all([
    supabase
      .from("drugs")
      .select("*, drug_doses(*), drug_references(*)")
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle(),
    supabase.from("drug_interactions").select("*").or(`drug_a_slug.eq.${slug},drug_b_slug.eq.${slug}`),
    supabase.from("bookmarks").select("id").eq("owner_id", viewer.id).eq("kind", "drug").eq("ref", slug).maybeSingle(),
  ]);

  if (!drug) notFound();

  const doses = ((drug as { drug_doses?: Array<{ id: string; indication_population: string; starting_dose: string; titration_schedule: string; target_dose_range: string; max_daily_dose: string; sort_order?: number }> }).drug_doses ?? [])
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const interactions = ixRes.data ?? [];
  const references = ((drug as { drug_references?: Array<{ id: string; title: string; publisher: string; licence: string }> }).drug_references ?? []);
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3">
        <Link href="/app/drugs" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-text">
          <ChevronLeft aria-hidden className="size-4" />
          All drug monographs
        </Link>
      </nav>

      <PageHeader
        eyebrow={DRUG_CATEGORY_LABELS[drug.category] ?? drug.category}
        title={drug.generic_name}
        description={`${drug.drug_class}${drug.brand_names?.length ? ` · Common names: ${drug.brand_names.join(", ")}` : ""}`}
        actions={
          <BookmarkButton
            kind="drug"
            refKey={drug.slug}
            label={drug.generic_name}
            initialSaved={Boolean(bmRes.data)}
            revalidateTarget={`/app/drugs/${drug.slug}`}
          />
        }
      />
      <DrugTabs />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <h2 className="text-base font-semibold">Mechanism, indications &amp; routes</h2>
            <p className="mt-2 text-sm">{drug.mechanism}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
              <div>
                <p className="text-xs font-semibold text-muted uppercase">Indications</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted">
                  {(drug.indications ?? []).map((ind: string) => <li key={ind}>{ind}</li>)}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted uppercase">Routes &amp; adverse effects</p>
                <p className="mt-1 text-xs font-medium">Routes: {(drug.routes ?? []).join(", ")}</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted">
                  {(drug.adverse_effects ?? []).map((ae: string) => <li key={ae}>{ae}</li>)}
                </ul>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Adult dosing, titration &amp; ceiling reference</h2>
            <div className="mt-3 space-y-3">
              {doses.map((dose) => (
                <div key={dose.id} className="rounded-xl border border-border p-4 text-sm">
                  <p className="font-semibold">{dose.indication_population}</p>
                  <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <div><dt className="text-muted">Starting dose</dt><dd className="font-medium">{dose.starting_dose}</dd></div>
                    <div><dt className="text-muted">Titration</dt><dd className="font-medium">{dose.titration_schedule || "Individualised"}</dd></div>
                    <div><dt className="text-muted">Target range</dt><dd className="font-medium">{dose.target_dose_range}</dd></div>
                    <div><dt className="text-muted">Maximum ceiling</dt><dd className="font-medium text-accent-strong">{dose.max_daily_dose}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Renal, hepatic, pregnancy &amp; overdose precautions</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-xs font-semibold text-muted uppercase">Renal considerations</dt><dd className="mt-0.5 text-muted">{drug.renal_considerations}</dd></div>
              <div><dt className="text-xs font-semibold text-muted uppercase">Hepatic considerations</dt><dd className="mt-0.5 text-muted">{drug.hepatic_considerations}</dd></div>
              <div><dt className="text-xs font-semibold text-muted uppercase">Pregnancy &amp; lactation</dt><dd className="mt-0.5 text-muted">{drug.pregnancy_lactation}</dd></div>
              <div className="rounded-xl border border-[var(--st-contradictory)]/30 bg-[var(--st-contradictory-bg)]/40 p-3">
                <dt className="text-xs font-semibold text-[var(--st-contradictory)] uppercase">Toxicity &amp; overdose</dt>
                <dd className="mt-0.5 text-xs">{drug.toxicity_overdose}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Curated rule-based drug interactions ({interactions.length})</h2>
            {interactions.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No pairwise entries in current psychiatry rule set; check full formulary for non-psychiatric interactors.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {interactions.map((ix) => {
                  const other = ix.drug_a_slug === slug ? ix.drug_b_slug : ix.drug_a_slug;
                  return (
                    <li key={ix.id} className="rounded-xl border border-border p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link href={`/app/drugs/${other}`} className="text-sm font-semibold capitalize hover:text-accent-strong hover:underline">
                          + {other.replace("-", " ")}
                        </Link>
                        <div className="flex gap-1.5">
                          <span className="rounded-full bg-[var(--st-contradictory-bg)] px-2 py-0.5 font-medium uppercase text-[var(--st-contradictory)]">
                            {ix.severity}
                          </span>
                          <span className="rounded-full bg-surface-2 px-2 py-0.5 capitalize text-muted">
                            {ix.clinical_significance}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-text">{ix.summary}</p>
                      <p className="mt-1 text-muted">Guidance: {ix.management_guidance}</p>
                      <p className="mt-1 text-[11px] text-muted">Source: {ix.source_reference}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <div className="flex items-center gap-2">
              <ShieldAlert aria-hidden className="size-4 text-warning" />
              <h2 className="text-sm font-semibold">Safety profile indicators</h2>
            </div>
            <dl className="mt-3 space-y-2 text-xs">
              <div><dt className="text-muted">QTc prolongation risk</dt><dd className="font-semibold capitalize">{drug.qt_risk}</dd></div>
              <div><dt className="text-muted">Serotonergic risk</dt><dd className="font-semibold capitalize">{drug.serotonergic_risk}</dd></div>
              <div><dt className="text-muted">Anticholinergic burden (ACB)</dt><dd className="font-semibold">{drug.anticholinergic_burden} / 3</dd></div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold">Monitoring requirements</h2>
            <p className="mt-2 text-xs text-muted">{drug.monitoring_summary}</p>
          </Card>

          <Card>
            <div className="flex items-center gap-2">
              <ShieldCheck aria-hidden className="size-4 text-accent" />
              <h2 className="text-sm font-semibold">References &amp; governance</h2>
            </div>
            <p className="mt-2 text-xs text-muted">
              Version v{drug.current_version} · Next review due {drug.next_review_at ? fmt.format(new Date(drug.next_review_at)) : "—"}
            </p>
            <ul className="mt-3 space-y-2 text-xs">
              {references.map((r) => (
                <li key={r.id} className="rounded-lg bg-surface-2 p-2.5">
                  <p className="font-medium">{r.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted">{r.publisher} · {r.licence}</p>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
