import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Card } from "@/components/ui/page-header";
import { ToolTabs } from "@/components/tools/tool-tabs";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { RatingScaleRunner } from "./scale-runner";

export async function generateMetadata({ params }: PageProps<"/app/tools/scales/[slug]">) {
  const { slug } = await params;
  return { title: `Scale · ${slug.toUpperCase()}` };
}

export default async function ScalePage({ params }: PageProps<"/app/tools/scales/[slug]">) {
  const { slug } = await params;
  const viewer = await getViewer();
  const supabase = await createClient();
  const signedIn = viewer?.mode === "signed-in" && Boolean(supabase);

  if (!supabase || !signedIn) {
    return (
      <>
        <PageHeader eyebrow="Psychiatry Instruments" title={slug.toUpperCase()} description="Sign in to view validated metadata and save assessments." />
        <ToolTabs />
        <Card className="text-sm text-muted">Sign in with a connected Supabase project to open validated scales.</Card>
      </>
    );
  }

  const [{ data: tool }, { data: allScales }, { data: cases }] = await Promise.all([
    supabase.from("clinical_tools").select("*").eq("slug", slug).eq("kind", "rating_scale").maybeSingle(),
    supabase.from("clinical_tools").select("slug, short_name").eq("kind", "rating_scale").eq("is_active", true).order("sort_order"),
    supabase.from("clinical_cases").select("id, title").order("updated_at", { ascending: false }).limit(25),
  ]);

  if (!tool) notFound();

  const thresholds = Array.isArray(tool.thresholds) ? (tool.thresholds as Array<{ range: string; label: string }>) : [];
  const refs = Array.isArray(tool.references_meta) ? (tool.references_meta as Array<{ title: string; licence?: string }>) : [];

  return (
    <>
      <PageHeader
        eyebrow={`Validated Scale · ${tool.licence_status.replace(/_/g, " ")}`}
        title={tool.title}
        description={tool.summary}
      />
      <ToolTabs />

      <div className="mb-6 flex flex-wrap gap-1.5">
        {(allScales ?? []).map((s) => (
          <Link
            key={s.slug}
            href={`/app/tools/scales/${s.slug}`}
            className={`min-h-9 inline-flex items-center rounded-lg border px-3 text-xs font-medium ${
              s.slug === slug ? "border-accent bg-accent-soft text-accent-strong" : "border-border bg-surface text-muted hover:text-text"
            }`}
          >
            {s.short_name}
          </Link>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <RatingScaleRunner
          slug={slug}
          restricted={tool.licence_status === "restricted_permission_required"}
          cases={(cases ?? []) as Array<{ id: string; title: string }>}
          signedIn={signedIn}
        />

        <aside className="space-y-4">
          <Card>
            <h2 className="text-sm font-semibold">Thresholds &amp; interpretation</h2>
            <ul className="mt-3 space-y-2 text-xs">
              {thresholds.map((t, i) => (
                <li key={i} className="rounded-lg bg-surface-2 p-2.5">
                  <p className="font-semibold">{t.range}</p>
                  <p className="text-muted">{t.label}</p>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <h2 className="text-sm font-semibold">Validation, licence &amp; limitations</h2>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div><dt className="text-muted">Validation population</dt><dd className="font-medium">{tool.validation_population}</dd></div>
              <div><dt className="text-muted">Licence &amp; rights</dt><dd className="font-medium">{tool.licence_holder}</dd></div>
              <div><dt className="text-muted">Clinical limitations</dt><dd className="text-muted">{tool.limitations}</dd></div>
            </dl>
            {refs.length > 0 && (
              <ul className="mt-3 border-t border-border pt-3 space-y-1 text-[11px] text-muted">
                {refs.map((r, i) => <li key={i}>{r.title}{r.licence ? ` (${r.licence})` : ""}</li>)}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
