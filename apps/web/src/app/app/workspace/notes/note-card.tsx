"use client";

import { useActionState, useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import { Card } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";
import { deleteNote, updateNote, type NoteState } from "./actions";

export type NoteItem = {
  id: string;
  title: string;
  body: string;
  updated_at: string;
};

export function NoteCard({ note, updatedLabel }: { note: NoteItem; updatedLabel: string }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<NoteState, FormData>(async (prev, fd) => {
    const res = await updateNote(prev, fd);
    if (res.ok) setEditing(false);
    return res;
  }, {});

  if (editing) {
    return (
      <Card>
        <form action={action} className="space-y-3">
          <input type="hidden" name="id" value={note.id} />
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-accent-strong">Edit note</h3>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="Cancel editing"
              className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <div>
            <label htmlFor={`title-${note.id}`} className="mb-1 block text-xs font-medium text-muted">Title</label>
            <input id={`title-${note.id}`} name="title" defaultValue={note.title} maxLength={200} className={inputClass} required />
          </div>
          <div>
            <label htmlFor={`body-${note.id}`} className="mb-1 block text-xs font-medium text-muted">Note</label>
            <textarea
              id={`body-${note.id}`}
              name="body"
              rows={5}
              defaultValue={note.body}
              maxLength={20000}
              className={`${inputClass} min-h-32 py-2 leading-relaxed`}
            />
            <p className="mt-1 text-xs text-muted">Do not include patient names, numbers or other identifiers.</p>
          </div>
          {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)} disabled={pending}>Cancel</Button>
          </div>
        </form>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold">{note.title}</h3>
          <p className="text-xs text-muted">Updated {updatedLabel}</p>
        </div>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label={`Edit note ${note.title}`}
            className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
          >
            <Pencil aria-hidden className="size-4" />
          </button>
          <form action={deleteNote}>
            <input type="hidden" name="id" value={note.id} />
            <button
              type="submit"
              aria-label={`Delete note ${note.title}`}
              className="grid size-11 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-danger"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </form>
        </div>
      </div>
      {note.body && <p className="mt-3 line-clamp-6 text-sm whitespace-pre-wrap">{note.body}</p>}
    </Card>
  );
}
