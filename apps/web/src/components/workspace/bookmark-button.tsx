"use client";

import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toggleBookmark } from "@/app/app/workspace/bookmarks/actions";
import type { BookmarkKind } from "@/lib/workspace/bookmarks";
import { Button } from "@/components/ui/button";

export function BookmarkButton({
  kind,
  refKey,
  label,
  initialSaved,
  disabled,
  revalidateTarget,
}: {
  kind: BookmarkKind;
  refKey: string;
  label: string;
  initialSaved: boolean;
  disabled?: boolean;
  revalidateTarget?: string;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    if (disabled || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await toggleBookmark({ kind, ref: refKey, label, revalidateTarget });
      if (res.error) setError(res.error);
      else setSaved(res.saved);
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={saved ? "primary" : "secondary"}
        onClick={onClick}
        disabled={disabled || pending}
        aria-pressed={saved}
        title={disabled ? "Sign in to save bookmarks" : undefined}
      >
        {saved ? <BookmarkCheck aria-hidden className="size-4" /> : <Bookmark aria-hidden className="size-4" />}
        {pending ? "Saving…" : saved ? "Bookmarked" : "Bookmark"}
      </Button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
