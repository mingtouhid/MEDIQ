import { NotebookPen } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";
import { NewNoteForm } from "./new-note";
import { NoteCard, type NoteItem } from "./note-card";

export const metadata = { title: "Notes" };

export default async function NotesPage() {
  const supabase = await createClient();
  let notes: NoteItem[] = [];
  let loadError = false;
  if (supabase) {
    const { data, error } = await supabase.from("notes").select("id, title, body, updated_at").order("updated_at", { ascending: false }).limit(100);
    notes = data ?? [];
    loadError = Boolean(error);
  }
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  return (
    <>
      <PageHeader eyebrow="My Workspace" title="Notes" description="Private to you. Nobody else, including administrators, can read them." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        <Card className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-4 text-base font-semibold">New note</h2>
          <NewNoteForm disabled={!supabase} />
        </Card>
        <div>
          {loadError && <p role="alert" className="mb-3 text-sm text-danger">Notes could not be loaded. Check your connection and refresh.</p>}
          {notes.length === 0 ? (
            <Card className="flex flex-col items-center justify-center py-14 text-center">
              <NotebookPen aria-hidden className="size-8 text-muted" />
              <p className="mt-3 text-sm font-medium">No notes yet</p>
              <p className="mt-1 max-w-sm text-sm text-muted">{supabase ? "Notes you save appear here, newest first." : "Connect a Supabase project to save notes."}</p>
            </Card>
          ) : (
            <ul className="grid gap-3 xl:grid-cols-2">
              {notes.map((n) => (
                <li key={n.id}>
                  <NoteCard note={n} updatedLabel={fmt.format(new Date(n.updated_at))} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
