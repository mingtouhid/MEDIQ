import Link from "next/link";
import { NotebookPen, Bookmark, FileStack, Target } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "My Workspace" };

const items = [
  { href: "/app/workspace/notes", icon: NotebookPen, title: "Notes", text: "Private notes and seminar notes", ready: true },
  { href: "/app/workspace/bookmarks", icon: Bookmark, title: "Bookmarks", text: "Saved topics, ICD entities and drugs", ready: true },
  { href: "/app/workspace", icon: FileStack, title: "Case logbook", text: "Anonymised case log (with the Clinical module)", ready: false },
  { href: "/app/workspace", icon: Target, title: "Learning goals", text: "Goals and competency tracking", ready: false },
];

export default function WorkspacePage() {
  return (
    <>
      <PageHeader title="My Workspace" description="Everything you save in MEDIQ, private to you." />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((i) => {
          const Icon = i.icon;
          const inner = (
            <div className={`flex h-full min-h-32 flex-col rounded-2xl border border-border bg-surface p-5 ${i.ready ? "hover:border-border-strong" : "opacity-70"}`}>
              <Icon aria-hidden className="size-5 text-accent" />
              <h2 className="mt-3 text-[15px] font-semibold">{i.title}</h2>
              <p className="mt-1 text-sm text-muted">{i.text}</p>
              {!i.ready && <p className="mt-auto pt-3 text-xs font-medium text-muted">Coming soon</p>}
            </div>
          );
          return <li key={i.title}>{i.ready ? <Link href={i.href}>{inner}</Link> : inner}</li>;
        })}
      </ul>
    </>
  );
}
