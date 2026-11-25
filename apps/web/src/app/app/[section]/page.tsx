import { notFound } from "next/navigation";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { primaryNav } from "@/config/navigation";
import { sectionPlans } from "@/config/sections";
import { PageHeader, Card } from "@/components/ui/page-header";
import { FindingStateChip, findingStates, type FindingStateKey } from "@/components/ui/finding-state";

export function generateStaticParams() {
  return Object.keys(sectionPlans).map((section) => ({ section }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/app/[section]">) {
  const { section } = await params;
  return { title: primaryNav.find((n) => n.key === section)?.label ?? "MEDIQ" };
}

export default async function SectionPage({ params }: PageProps<"/app/[section]">) {
  const { section } = await params;
  const nav = primaryNav.find((n) => n.key === section);
  const plan = sectionPlans[section];
  if (!nav || !plan) notFound();
  const Icon = nav.icon;

  return (
    <>
      <PageHeader eyebrow={`Coming in ${nav.milestone}`} title={nav.label} description={nav.description} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-strong"><Icon aria-hidden className="size-5" /></span>
            <h2 className="text-base font-semibold">What this section will do</h2>
          </div>
          <ul className="mt-4 space-y-3">
            {plan.points.map((p) => (
              <li key={p} className="flex gap-3 text-sm">
                <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </Card>
        <div className="grid content-start gap-4">
          {plan.safety && (
            <Card>
              <div className="flex items-center gap-2">
                <ShieldAlert aria-hidden className="size-5 text-warning" />
                <h2 className="text-sm font-semibold">Safety boundary</h2>
              </div>
              <p className="mt-2 text-sm text-muted">{plan.safety}</p>
            </Card>
          )}
          {section === "clinical" && (
            <Card>
              <h2 className="text-sm font-semibold">How case information will be shown</h2>
              <p className="mt-1 text-sm text-muted">Each kind of information has its own icon, label and colour. &ldquo;Not assessed&rdquo; never looks like a negative finding.</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {(Object.keys(findingStates) as FindingStateKey[]).map((k) => (
                  <li key={k}><FindingStateChip state={k} /></li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
