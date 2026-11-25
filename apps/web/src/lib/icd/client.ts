import "server-only";

/**
 * WHO ICD-11 API client (ADR-007). Server-side only: credentials never reach the browser.
 *
 * - Without credentials it uses WHO's open development/test server, which WHO says is for
 *   development and testing only and may not be fully up to date.
 * - With ICD_CLIENT_ID + ICD_CLIENT_SECRET it uses the official API (icd.who.int) via the
 *   OAuth2 client-credentials flow (scope icdapi_access); tokens last ~1 hour and are cached
 *   in memory until 5 minutes before expiry.
 * WHO content is returned unaltered (licence CC BY-ND 3.0 IGO); only markup is stripped.
 */

export const ICD_RELEASE = process.env.ICD_RELEASE ?? "2026-01";
export const ICD_LANGUAGE = "en";
const TEST_SERVER = "https://icd11restapi-developer-test.azurewebsites.net";
const OFFICIAL_SERVER = "https://id.who.int";
const TOKEN_URL = "https://icdaccessmanagement.who.int/connect/token";

const hasCredentials = Boolean(process.env.ICD_CLIENT_ID && process.env.ICD_CLIENT_SECRET);
export const ICD_SOURCE: "official" | "test" = hasCredentials ? "official" : "test";
const BASE = process.env.ICD_API_BASE ?? (hasCredentials ? OFFICIAL_SERVER : TEST_SERVER);

let token: { value: string; expiresAt: number } | null = null;

async function getToken(): Promise<string | null> {
  if (!hasCredentials) return null;
  if (token && Date.now() < token.expiresAt) return token.value;
  const basic = Buffer.from(`${process.env.ICD_CLIENT_ID}:${process.env.ICD_CLIENT_SECRET}`).toString("base64");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials&scope=icdapi_access",
    cache: "no-store",
  });
  if (!res.ok) throw new IcdError("auth_failed", `WHO token request failed (${res.status})`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: json.access_token, expiresAt: Date.now() + (json.expires_in - 300) * 1000 };
  return token.value;
}

export class IcdError extends Error {
  constructor(public code: "unavailable" | "not_found" | "auth_failed" | "bad_request", message: string) {
    super(message);
  }
}

/** Public WHO content: cached on the server for a day (keyed by release via the URL). */
async function icdFetch<T>(path: string): Promise<T> {
  const t = await getToken();
  const headers: Record<string, string> = { Accept: "application/json", "API-Version": "v2", "Accept-Language": ICD_LANGUAGE };
  if (t) headers.Authorization = `Bearer ${t}`;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { headers, next: { revalidate: 86400 }, signal: AbortSignal.timeout(10000) });
  } catch {
    throw new IcdError("unavailable", "The WHO ICD service could not be reached.");
  }
  if (res.status === 404) throw new IcdError("not_found", "No such ICD-11 entity in this release.");
  if (!res.ok) throw new IcdError("unavailable", `The WHO ICD service answered ${res.status}.`);
  return (await res.json()) as T;
}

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

type LangString = { "@language"?: string; "@value": string };
type RawEntity = {
  "@id": string;
  code?: string;
  title: LangString;
  definition?: LangString;
  longDefinition?: LangString;
  codingNote?: LangString;
  parent?: string[];
  child?: string[];
  inclusion?: { label: LangString }[];
  exclusion?: { label: LangString; linearizationReference?: string }[];
  browserUrl?: string;
  classKind?: string;
};

export type IcdLink = { key: string | null; uri: string; code?: string; title: string };
export type IcdEntity = {
  key: string;
  uri: string;
  code: string | null;
  title: string;
  definition: string | null;
  codingNote: string | null;
  classKind: string | null;
  inclusions: string[];
  exclusions: IcdLink[];
  parents: IcdLink[];
  children: IcdLink[];
  browserUrl: string | null;
  release: string;
  source: typeof ICD_SOURCE;
  retrievedAt: string;
};

export type IcdSearchHit = { key: string | null; uri: string; code: string | null; title: string; chapter: string | null; isLeaf: boolean };

export async function searchIcd(q: string, limit = 25): Promise<IcdSearchHit[]> {
  const query = q.trim().slice(0, 100);
  if (query.length < 2) return [];
  const params = new URLSearchParams({ q: query, flatResults: "true", highlightingEnabled: "false", useFlexisearch: "true" });
  const data = await icdFetch<{ destinationEntities?: { id: string; title: string; theCode?: string; chapter?: string; isLeaf?: boolean }[]; error?: boolean }>(
    `/icd/release/11/${ICD_RELEASE}/mms/search?${params}`,
  );
  if (data.error) throw new IcdError("bad_request", "WHO could not run this search.");
  return (data.destinationEntities ?? []).slice(0, limit).map((e) => ({
    key: entityKey(e.id),
    uri: e.id,
    code: e.theCode || null,
    title: stripMarkup(e.title),
    chapter: e.chapter ?? null,
    isLeaf: Boolean(e.isLeaf),
  }));
}

async function rawEntity(key: string) {
  if (!isValidKey(key)) throw new IcdError("bad_request", "Invalid ICD-11 entity id.");
  return icdFetch<RawEntity>(`/icd/release/11/${ICD_RELEASE}/mms/${key}`);
}

async function linkFor(uri: string): Promise<IcdLink> {
  const key = entityKey(uri);
  if (!key) return { key: null, uri, title: uri };
  try {
    const e = await rawEntity(key);
    return { key, uri, code: e.code || undefined, title: stripMarkup(e.title["@value"]) };
  } catch {
    return { key, uri, title: "(title unavailable)" };
  }
}

export async function getIcdEntity(key: string): Promise<IcdEntity> {
  const e = await rawEntity(key);
  const [parents, children, exclusionCodes] = await Promise.all([
    Promise.all((e.parent ?? []).slice(0, 5).map(linkFor)),
    Promise.all((e.child ?? []).slice(0, 40).map(linkFor)),
    Promise.all((e.exclusion ?? []).slice(0, 30).map((x) => (x.linearizationReference ? linkFor(x.linearizationReference) : null))),
  ]);
  return {
    key,
    uri: e["@id"],
    code: e.code || null,
    title: stripMarkup(e.title["@value"]),
    definition: e.definition ? stripMarkup(e.definition["@value"]) : null,
    codingNote: e.codingNote ? stripMarkup(e.codingNote["@value"]) : null,
    classKind: e.classKind ?? null,
    inclusions: (e.inclusion ?? []).map((i) => stripMarkup(i.label["@value"])),
    // WHO's own exclusion label is kept as written; the code comes from the entity it points to.
    exclusions: (e.exclusion ?? []).slice(0, 30).map((x, i) => {
      const uri = x.linearizationReference ?? "";
      return { key: uri ? entityKey(uri) : null, uri, code: exclusionCodes[i]?.code, title: stripMarkup(x.label["@value"]) };
    }),
    parents,
    children,
    browserUrl: e.browserUrl && e.browserUrl !== "NA" ? e.browserUrl : null,
    release: ICD_RELEASE,
    source: ICD_SOURCE,
    retrievedAt: new Date().toISOString(),
  };
}
