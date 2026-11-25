import { Trash2, NotebookPen } from "lucide-react";
import { PageHeader, Card } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";
import { NewNoteForm } from "./new-note";
import { deleteNote } from "./actions";

export const metadata = { title: "Notes" };

type Note = { id: string; title: string; body: string; updated_at: string };

export default async function NotesPage() {
  const supabase = await createClient();
  let notes: Note[] = [];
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
                  <Card>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-semibold">{n.title}</h3>
                        <p className="text-xs text-muted">Updated {fmt.format(new Date(n.updated_at))}</p>
                      </div>
                      <form action={deleteNote}>
                        <input type="hidden" name="id" value={n.id} />
                        <button type="submit" aria-label={`Delete note ${n.title}`} className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger">
                          <Trash2 aria-hidden className="size-4" />
                        </button>
                      </form>
                    </div>
                    {n.body && <p className="mt-3 line-clamp-6 text-sm whitespace-pre-wrap">{n.body}</p>}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
