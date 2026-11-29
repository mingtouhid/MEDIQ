export const BOOKMARK_KINDS = ["icd_entity", "topic", "drug", "pathway", "tool", "note"] as const;
export type BookmarkKind = (typeof BOOKMARK_KINDS)[number];

export const bookmarkKindLabels: Record<BookmarkKind, string> = {
  icd_entity: "ICD-11",
  topic: "Knowledge",
  drug: "Drug",
  pathway: "Pathway",
  tool: "Tool",
  note: "Note",
};

/** Maps a stored bookmark reference to its safe internal /app URL. */
export function bookmarkHref(kind: BookmarkKind, ref: string): string {
  const clean = ref.trim();
  switch (kind) {
    case "icd_entity":
      return /^\d{1,12}(\/(unspecified|other))?$/.test(clean) ? `/app/icd/entity/${clean}` : "/app/icd";
    case "topic":
      return clean ? `/app/knowledge/${encodeURIComponent(clean)}` : "/app/knowledge";
    case "drug":
      return "/app/drugs";
    case "pathway":
      return "/app/clinical";
    case "tool":
      return "/app/tools";
    case "note":
      return "/app/workspace/notes";
  }
}
