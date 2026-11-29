import Link from "next/link";
import { ArrowRight, ShieldCheck, NotebookPen, Bookmark } from "lucide-react";
import { primaryNav } from "@/config/navigation";
import { PageHeader, Card } from "@/components/ui/page-header";
import { getViewer } from "@/lib/auth";

export const metadata = { title: "Home" };

const milestoneTone: Record<string, string> = {
  M1: "bg-accent-soft text-accent-strong",
  Preview: "bg-accent-soft text-accent-strong",
};
const milestoneLabel = (m: string) => (m === "M1" ? "Available" : m === "Preview" ? "Preview" : `Coming in ${m}`);

export default async function Dashboard() {
  const viewer = await getViewer();
  const first = viewer?.mode === "signed-in" ? viewer.displayName.split(" ")[0] : "Doctor";
  const sections = primaryNav.filter((n) => n.key !== "home");

  return (
    <div className="grid gap-6 3xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <PageHeader eyebrow="Psychiatry" title={`Welcome, ${first}`} description="One case. Complete intelligence. Choose where to start." />

        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {sections.map((s) => {
            const Icon = s.icon;
            return (
              <li key={s.key}>
                <Link
                  href={s.href}
                  className="group flex h-full min-h-32 flex-col rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-border-strong"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-strong"><Icon aria-hidden className="size-5" /></span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${milestoneTone[s.milestone] ?? "bg-surface-2 text-muted"}`}>
                      {milestoneLabel(s.milestone)}
                    </span>
                  </div>
                  <h2 className="mt-4 text-[15px] font-semibold">{s.label}</h2>
                  <p className="mt-1 flex-1 text-sm text-muted">{s.description}</p>
                  <ArrowRight aria-hidden className="mt-3 size-4 text-muted transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="grid content-start gap-4 sm:max-3xl:grid-cols-2" aria-label="Context">
        <Card>
          <div className="flex items-center gap-2">
            <ShieldCheck aria-hidden className="size-5 text-accent" />
            <h2 className="text-sm font-semibold">Before you enter a case</h2>
          </div>
          <p className="mt-2 text-sm text-muted">
            Do not enter names, phone numbers, addresses, hospital numbers or other identifiers. Use anonymised or fictional details. MEDIQ supports clinicians; it does not replace clinical judgement.
          </p>
        </Card>
        <Card>
          <h2 className="text-sm font-semibold">Your workspace</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-surface-2" href="/app/workspace/notes"><NotebookPen aria-hidden className="size-4 text-accent" /> Notes</Link></li>
            <li><Link className="flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-surface-2" href="/app/workspace/bookmarks"><Bookmark aria-hidden className="size-4 text-accent" /> Bookmarks and saved items</Link></li>
          </ul>
        </Card>
      </aside>
    </div>
  );
}
