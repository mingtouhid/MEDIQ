"use client";

import { useActionState, useEffect, useRef } from "react";
import { createNote, type NoteState } from "./actions";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/auth-card";

export function NewNoteForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState<NoteState, FormData>(createNote, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) formRef.current?.reset(); }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <div>
        <label htmlFor="title" className="mb-1.5 block text-sm font-medium">Title</label>
        <input id="title" name="title" maxLength={200} className={inputClass} disabled={disabled} />
      </div>
      <div>
        <label htmlFor="body" className="mb-1.5 block text-sm font-medium">Note</label>
        <textarea id="body" name="body" rows={6} maxLength={20000} disabled={disabled}
          className={`${inputClass} min-h-36 py-2 leading-relaxed`} aria-describedby="note-warning" />
        <p id="note-warning" className="mt-1.5 text-xs text-muted">Do not include patient names, numbers or other identifiers.</p>
      </div>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-accent-strong">Saved.</p>}
      <Button type="submit" disabled={disabled || pending}>{pending ? "Saving…" : "Save note"}</Button>
    </form>
  );
}
