import "server-only";
import {
  SUPPORTED_ICD_RELEASES,
  axisLabelFromUri,
  entityKey,
  foundationIdFromUri,
  isValidCodeString,
  isValidFoundationId,
  isValidKey,
  stripMarkup,
  type IcdLink,
  type IcdPostcoordinationAxis,
  type IcdReleaseId,
} from "./shared";

export {
  SUPPORTED_ICD_RELEASES,
  axisLabelFromUri,
  entityKey,
  foundationIdFromUri,
  isValidCodeString,
  isValidFoundationId,
  isValidKey,
  stripMarkup,
  type IcdLink,
  type IcdPostcoordinationAxis,
  type IcdReleaseId,
};

/**
 * WHO ICD-11 API client (ADR-007, ADR-015). Server-side only: credentials never reach the browser.
 *
 * - Without credentials it uses WHO's open development/test server, which WHO says is for
 *   development and testing only and may not be fully up to date.
 * - With ICD_CLIENT_ID + ICD_CLIENT_SECRET it uses the official API (id.who.int) via the
 *   OAuth2 client-credentials flow (scope icdapi_access); tokens last ~1 hour and are cached
 *   in memory until 5 minutes before expiry.
 * WHO content is returned unaltered (licence CC BY-ND 3.0 IGO); only markup is stripped.
 */

export const ICD_RELEASE: IcdReleaseId = SUPPORTED_ICD_RELEASES.includes(process.env.ICD_RELEASE as IcdReleaseId)
  ? (process.env.ICD_RELEASE as IcdReleaseId)
  : "2026-01";
export const ICD_LANGUAGE = "en";
const TEST_SERVER = "https://icd11restapi-developer-test.azurewebsites.net";
const OFFICIAL_SERVER = "https://id.who.int";
const TOKEN_URL = "https://icdaccessmanagement.who.int/connect/token";

const hasCredentials = Boolean(process.env.ICD_CLIENT_ID && process.env.ICD_CLIENT_SECRET);
export const ICD_SOURCE: "official" | "test" = hasCredentials ? "official" : "test";
const BASE = process.env.ICD_API_BASE ?? (hasCredentials ? OFFICIAL_SERVER : TEST_SERVER);

let token: { value: string; expiresAt: number } | null = null;
let inFlightToken: Promise<string | null> | null = null;

export function normalizeRelease(raw?: string | null): IcdReleaseId {
  if (raw && (SUPPORTED_ICD_RELEASES as readonly string[]).includes(raw)) {
    return raw as IcdReleaseId;
  }
  return ICD_RELEASE;
}

async function getToken(): Promise<string | null> {
  if (!hasCredentials) return null;
  if (token && Date.now() < token.expiresAt) return token.value;
  if (inFlightToken) return inFlightToken;

  inFlightToken = (async () => {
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
  })().finally(() => {
    inFlightToken = null;
  });

  return inFlightToken;
}

export class IcdError extends Error {
  constructor(
    public code: "unavailable" | "not_found" | "auth_failed" | "bad_request" | "rate_limited",
    message: string,
  ) {
    super(message);
  }
}

const RETRY_STATUSES = new Set([429, 502, 503, 504]);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Public WHO content: cached on the server for a day (keyed by release via the URL), with transient retries. */
async function icdFetch<T>(path: string, retries = 2): Promise<T> {
  const t = await getToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    "API-Version": "v2",
    "Accept-Language": ICD_LANGUAGE,
  };
  if (t) headers.Authorization = `Bearer ${t}`;

  let lastStatus: number | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        headers,
        next: { revalidate: 86400 },
        signal: AbortSignal.timeout(10000),
      });
      if (res.status === 404) throw new IcdError("not_found", "No such ICD-11 entity in this release.");
      if (RETRY_STATUSES.has(res.status)) {
        lastStatus = res.status;
        if (attempt < retries) {
          await sleep(200 * (attempt + 1));
          continue;
        }
        if (res.status === 429) {
          throw new IcdError("rate_limited", "The WHO ICD service rate-limited this request. Try again shortly.");
        }
        throw new IcdError("unavailable", `The WHO ICD service answered ${res.status}.`);
      }
      if (!res.ok) throw new IcdError("unavailable", `The WHO ICD service answered ${res.status}.`);
      return (await res.json()) as T;
    } catch (e) {
      if (e instanceof IcdError) throw e;
      if (attempt < retries) {
        await sleep(200 * (attempt + 1));
        continue;
      }
      throw new IcdError("unavailable", "The WHO ICD service could not be reached.");
    }
  }
  throw new IcdError("unavailable", `The WHO ICD service answered ${lastStatus ?? "error"}.`);
}

/** Raw JSON proxy for WHO Embedded Coding Tool; allows only read-only ICD release/entity paths. */
export async function proxyWhoJson(pathSegments: string[], searchParams: URLSearchParams): Promise<unknown> {
  if (pathSegments.some((seg) => !seg || seg === "." || seg === ".." || /[\\?#]/.test(seg))) {
    throw new IcdError("bad_request", "Invalid ICD API path.");
  }
  const joined = pathSegments.join("/");
  if (!/^icd\/(release\/11\/|entity(\/|$))/.test(joined)) {
    throw new IcdError("bad_request", "Path is outside the allowed WHO ICD-11 namespace.");
  }
  const qs = searchParams.toString();
  const target = `/${joined}${qs ? `?${qs}` : ""}`;
  return icdFetch<unknown>(target);
}

type LangString = { "@language"?: string; "@value": string };
type RawPostcoordinationScale = {
  "@id"?: string;
  axisName: string;
  requiredPostcoordination?: boolean | string;
  allowMultipleValues?: string;
  scaleEntity?: string[];
};
type RawEntity = {
  "@id": string;
  source?: string;
  code?: string;
  title: LangString;
  definition?: LangString;
  longDefinition?: LangString;
  codingNote?: LangString;
  diagnosticCriteria?: LangString;
  parent?: string[];
  child?: string[];
  ancestor?: string[];
  descendant?: string[];
  inclusion?: { label: LangString }[];
  exclusion?: { label: LangString; linearizationReference?: string }[];
  postcoordinationScale?: RawPostcoordinationScale[];
  browserUrl?: string;
  classKind?: string;
};

export type IcdEntity = {
  key: string;
  uri: string;
  foundationUri: string | null;
  foundationId: string | null;
  code: string | null;
  title: string;
  definition: string | null;
  diagnosticCriteria: string | null;
  codingNote: string | null;
  classKind: string | null;
  inclusions: string[];
  exclusions: IcdLink[];
  parents: IcdLink[];
  children: IcdLink[];
  postcoordination: IcdPostcoordinationAxis[];
  browserUrl: string | null;
  release: IcdReleaseId;
  source: typeof ICD_SOURCE;
  retrievedAt: string;
};

export type IcdFoundationEntity = {
  id: string;
  uri: string;
  title: string;
  definition: string | null;
  diagnosticCriteria: string | null;
  parents: { id: string | null; uri: string; title: string }[];
  children: { id: string | null; uri: string; title: string }[];
  browserUrl: string | null;
  source: typeof ICD_SOURCE;
  retrievedAt: string;
};

export type IcdSearchHit = { key: string | null; uri: string; code: string | null; title: string; chapter: string | null; isLeaf: boolean };

export type IcdCodeInfoResult = {
  codeString: string;
  release: IcdReleaseId;
  stemId: string | null;
  stemCode: string | null;
  stemKey: string | null;
  axes: { axis: string; uri: string; code: string | null }[];
  source: typeof ICD_SOURCE;
};

export async function searchIcd(q: string, limit = 25, release?: string | null): Promise<IcdSearchHit[]> {
  const rel = normalizeRelease(release);
  const query = q.trim().slice(0, 100);
  if (query.length < 2) return [];
  const params = new URLSearchParams({ q: query, flatResults: "true", highlightingEnabled: "false", useFlexisearch: "true" });
  const data = await icdFetch<{ destinationEntities?: { id: string; title: string; theCode?: string; chapter?: string; isLeaf?: boolean }[]; error?: boolean }>(
    `/icd/release/11/${rel}/mms/search?${params}`,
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

async function rawEntity(key: string, release: IcdReleaseId) {
  if (!isValidKey(key)) throw new IcdError("bad_request", "Invalid ICD-11 entity id.");
  return icdFetch<RawEntity>(`/icd/release/11/${release}/mms/${key}`);
}

async function linkFor(uri: string, release: IcdReleaseId): Promise<IcdLink> {
  const key = entityKey(uri);
  if (!key) return { key: null, uri, title: uri };
  try {
    const e = await rawEntity(key, release);
    return { key, uri, code: e.code || undefined, title: stripMarkup(e.title["@value"]) };
  } catch {
    return { key, uri, title: "(title unavailable)" };
  }
}

export async function getIcdEntity(key: string, release?: string | null): Promise<IcdEntity> {
  const rel = normalizeRelease(release);
  const e = await rawEntity(key, rel);
  const foundationUri = e.source ?? null;
  const fId = foundationIdFromUri(foundationUri);

  const scaleUris = (e.postcoordinationScale ?? []).slice(0, 8);

  const [parents, children, exclusionCodes, foundationCriteria, scaleLinks] = await Promise.all([
    Promise.all((e.parent ?? []).slice(0, 5).map((u) => linkFor(u, rel))),
    Promise.all((e.child ?? []).slice(0, 40).map((u) => linkFor(u, rel))),
    Promise.all((e.exclusion ?? []).slice(0, 30).map((x) => (x.linearizationReference ? linkFor(x.linearizationReference, rel) : null))),
    fId
      ? icdFetch<RawEntity>(`/icd/entity/${fId}?include=diagnosticCriteria`)
          .then((f) => (f.diagnosticCriteria ? stripMarkup(f.diagnosticCriteria["@value"]) : null))
          .catch(() => null)
      : Promise.resolve(null),
    Promise.all(
      scaleUris.map((s) => Promise.all((s.scaleEntity ?? []).slice(0, 10).map((u) => linkFor(u, rel)))),
    ),
  ]);

  const postcoordination: IcdPostcoordinationAxis[] = scaleUris.map((s, idx) => ({
    id: s["@id"] ?? s.axisName,
    axisName: s.axisName,
    axisLabel: axisLabelFromUri(s.axisName),
    required: s.requiredPostcoordination === true || s.requiredPostcoordination === "true",
    allowMultiple: s.allowMultipleValues === "AllowAlways",
    scaleEntities: scaleLinks[idx] ?? [],
  }));

  return {
    key,
    uri: e["@id"],
    foundationUri,
    foundationId: fId,
    code: e.code || null,
    title: stripMarkup(e.title["@value"]),
    definition: e.definition ? stripMarkup(e.definition["@value"]) : null,
    diagnosticCriteria: foundationCriteria,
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
    postcoordination,
    browserUrl: e.browserUrl && e.browserUrl !== "NA" ? e.browserUrl : null,
    release: rel,
    source: ICD_SOURCE,
    retrievedAt: new Date().toISOString(),
  };
}

async function foundationLinkFor(uri: string): Promise<{ id: string | null; uri: string; title: string }> {
  const id = foundationIdFromUri(uri);
  if (!id) return { id: null, uri, title: uri };
  try {
    const e = await icdFetch<RawEntity>(`/icd/entity/${id}`);
    return { id, uri, title: stripMarkup(e.title["@value"]) };
  } catch {
    return { id, uri, title: "(title unavailable)" };
  }
}

export async function getFoundationEntity(foundationId: string): Promise<IcdFoundationEntity> {
  if (!isValidFoundationId(foundationId)) {
    throw new IcdError("bad_request", "Invalid WHO Foundation entity id.");
  }
  const e = await icdFetch<RawEntity>(`/icd/entity/${foundationId}?include=diagnosticCriteria`);
  const [parents, children] = await Promise.all([
    Promise.all((e.parent ?? []).slice(0, 10).map(foundationLinkFor)),
    Promise.all((e.child ?? []).slice(0, 40).map(foundationLinkFor)),
  ]);
  return {
    id: foundationId,
    uri: e["@id"],
    title: stripMarkup(e.title["@value"]),
    definition: e.definition ? stripMarkup(e.definition["@value"]) : null,
    diagnosticCriteria: e.diagnosticCriteria ? stripMarkup(e.diagnosticCriteria["@value"]) : null,
    parents,
    children,
    browserUrl: e.browserUrl && e.browserUrl !== "NA" ? e.browserUrl : null,
    source: ICD_SOURCE,
    retrievedAt: new Date().toISOString(),
  };
}

export async function validateIcdCode(codeString: string, release?: string | null): Promise<IcdCodeInfoResult> {
  const rel = normalizeRelease(release);
  const clean = codeString.trim();
  if (!isValidCodeString(clean)) {
    throw new IcdError("bad_request", "Invalid ICD-11 code or postcoordination cluster format.");
  }

  type RawCodeInfo = {
    code?: string;
    stemId?: string;
    stemCode?: string;
    [axis: string]: unknown;
  };
  const info = await icdFetch<RawCodeInfo>(`/icd/release/11/${rel}/mms/codeinfo/${encodeURIComponent(clean)}`);
  const axes: { axis: string; uri: string; code: string | null }[] = [];
  for (const [k, v] of Object.entries(info)) {
    if (k === "stemId" || k === "stemCode" || k === "code" || k.startsWith("@")) continue;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (typeof item === "string" && item.startsWith("http")) {
          axes.push({ axis: axisLabelFromUri(k), uri: item, code: null });
        } else if (item && typeof item === "object" && "uri" in item && typeof (item as { uri?: unknown }).uri === "string") {
          const obj = item as { uri: string; code?: string };
          axes.push({ axis: axisLabelFromUri(k), uri: obj.uri, code: obj.code ?? null });
        }
      }
    } else if (typeof v === "string" && v.startsWith("http")) {
      axes.push({ axis: axisLabelFromUri(k), uri: v, code: null });
    }
  }

  const stemUri = info.stemId ?? null;
  return {
    codeString: info.code ?? clean,
    release: rel,
    stemId: stemUri,
    stemCode: info.stemCode ?? null,
    stemKey: stemUri ? entityKey(stemUri) : null,
    axes,
    source: ICD_SOURCE,
  };
}
