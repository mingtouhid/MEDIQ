export const SUPPORTED_ICD_RELEASES = ["2026-01", "2025-01", "2024-01"] as const;
export type IcdReleaseId = (typeof SUPPORTED_ICD_RELEASES)[number];

export type IcdLink = { key: string | null; uri: string; code?: string; title: string };

export type IcdPostcoordinationAxis = {
  id: string;
  axisName: string;
  axisLabel: string;
  required: boolean;
  allowMultiple: boolean;
  scaleEntities: IcdLink[];
};

/** Remove WHO's highlight markup (<em class='found'>) without changing the words. */
export function stripMarkup(s: string | undefined | null): string {
  return (s ?? "").replace(/<[^>]+>/g, "");
}

/** "http://id.who.int/icd/release/11/2026-01/mms/1456478153/unspecified" -> "1456478153/unspecified" */
export function entityKey(uri: string): string | null {
  const m = uri.match(/\/mms\/(\d+(?:\/(?:unspecified|other))?)$/);
  return m ? m[1] : null;
}

export function isValidKey(key: string) {
  return /^\d{1,12}(\/(unspecified|other))?$/.test(key);
}

/** "http://id.who.int/icd/entity/1456478153" -> "1456478153" */
export function foundationIdFromUri(uri?: string | null): string | null {
  if (!uri) return null;
  const m = uri.match(/\/icd\/entity\/(\d{1,12})(?:$|[/?#])/);
  return m ? m[1] : null;
}

export function isValidFoundationId(id: string): boolean {
  return /^\d{1,12}$/.test(id);
}

export function isValidCodeString(code: string): boolean {
  const c = code.trim();
  return c.length >= 2 && c.length <= 120 && /^[A-Za-z0-9.&/*+\-]+$/.test(c) && !c.includes("..");
}

export function axisLabelFromUri(axisUri: string): string {
  const tail = axisUri.split("/").filter(Boolean).pop() ?? axisUri;
  return tail
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}
