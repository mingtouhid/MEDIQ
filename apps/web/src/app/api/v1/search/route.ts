import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk } from "@/lib/api/response";
import { getViewer } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { searchIcd } from "@/lib/icd/client";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";
import { escapeIlike, filterStaticCommands, type SearchItem } from "@/lib/search/commands";
import { createClient } from "@/lib/supabase/server";
import { bookmarkHref, bookmarkKindLabels, type BookmarkKind } from "@/lib/workspace/bookmarks";

export const dynamic = "force-dynamic";

const querySchema = z.string().trim().min(2, "Enter at least 2 characters.").max(100);
const scopeSchema = z.enum(["all", "local", "icd"]).default("all");

/**
 * GET /api/v1/search?q=...
 * Native deterministic search across app sections, user notes/bookmarks (RLS-scoped),
 * and WHO ICD-11 (never sends queries to a generative model).
 */
export async function GET(request: NextRequest) {
  const viewer = await getViewer();
  if (isSupabaseConfigured && !viewer) {
    return apiError("unauthenticated", "Sign in required.", 401);
  }

  const limited = enforceApiRateLimit(
    request,
    API_RATE_LIMITS.search,
    viewer?.mode === "signed-in" ? viewer.id : null,
  );
  if (!limited.ok) return limited.response;

  const rawQ = request.nextUrl.searchParams.get("q") ?? "";
  const parsed = querySchema.safeParse(rawQ);
  if (!parsed.success) {
    return apiError("validation_error", parsed.error.issues[0].message, 400);
  }
  const scope = scopeSchema.catch("all").parse(request.nextUrl.searchParams.get("scope") ?? "all");
  const q = parsed.data;
  const pattern = `%${escapeIlike(q)}%`;

  const includeLocal = scope !== "icd";
  const includeIcd = scope !== "local";
  const sectionHits = includeLocal ? filterStaticCommands(q).slice(0, 5) : [];
  const supabase = includeLocal ? await createClient() : null;

  type NoteHit = { id: string; title: string };
  type BookmarkHit = { id: string; kind: BookmarkKind; ref: string; label: string };
  type TopicHit = { id: string; slug: string; title: string; summary: string };
  type CaseHit = { id: string; title: string; care_setting: string; chief_complaint: string };
  type PathwayHit = { id: string; slug: string; title: string; summary: string };
  type DrugHit = { id: string; slug: string; generic_name: string; drug_class: string };
  type ToolHit = { slug: string; kind: string; short_name: string; title: string };

  const workspacePromise: Promise<{
    notes: NoteHit[];
    bookmarks: BookmarkHit[];
    topics: TopicHit[];
    cases: CaseHit[];
    pathways: PathwayHit[];
    drugs: DrugHit[];
    tools: ToolHit[];
  }> =
    includeLocal && supabase && viewer?.mode === "signed-in"
      ? Promise.all([
          supabase.from("notes").select("id, title").ilike("title", pattern).order("updated_at", { ascending: false }).limit(5),
          supabase.from("bookmarks").select("id, kind, ref, label").ilike("label", pattern).order("created_at", { ascending: false }).limit(5),
          supabase
            .from("topics")
            .select("id, slug, title, summary")
            .eq("status", "published")
            .textSearch("search_vector", q, { type: "websearch", config: "english" })
            .limit(5),
          supabase
            .from("clinical_cases")
            .select("id, title, care_setting, chief_complaint")
            .ilike("title", pattern)
            .order("updated_at", { ascending: false })
            .limit(5),
          supabase
            .from("clinical_pathways")
            .select("id, slug, title, summary")
            .eq("status", "published")
            .textSearch("search_vector", q, { type: "websearch", config: "english" })
            .limit(5),
          supabase
            .from("drugs")
            .select("id, slug, generic_name, drug_class")
            .eq("status", "published")
            .ilike("generic_name", pattern)
            .limit(5),
          supabase
            .from("clinical_tools")
            .select("slug, kind, short_name, title")
            .eq("is_active", true)
            .ilike("title", pattern)
            .limit(5),
        ]).then(([notesRes, bookmarksRes, topicsRes, casesRes, pathwaysRes, drugsRes, toolsRes]) => ({
          notes: (notesRes.data ?? []) as NoteHit[],
          bookmarks: (bookmarksRes.data ?? []) as BookmarkHit[],
          topics: (topicsRes.data ?? []) as TopicHit[],
          cases: (casesRes.data ?? []) as CaseHit[],
          pathways: (pathwaysRes.data ?? []) as PathwayHit[],
          drugs: (drugsRes.data ?? []) as DrugHit[],
          tools: (toolsRes.data ?? []) as ToolHit[],
        }))
      : Promise.resolve({ notes: [], bookmarks: [], topics: [], cases: [], pathways: [], drugs: [], tools: [] });

  const icdPromise = includeIcd
    ? searchIcd(q, 8)
        .then((hits) => ({ ok: true as const, hits }))
        .catch(() => ({ ok: false as const, hits: [] }))
    : Promise.resolve({ ok: true as const, hits: [] });

  const [workspaceRes, icdRes] = await Promise.all([workspacePromise, icdPromise]);

  const caseHits: SearchItem[] = workspaceRes.cases.map((c) => ({
    id: `case-${c.id}`,
    label: c.title,
    hint: `${c.care_setting.replace("_", " ")}${c.chief_complaint ? ` · ${c.chief_complaint}` : ""}`,
    href: `/app/clinical/cases/${c.id}`,
    source: "case",
  }));

  const pathwayHits: SearchItem[] = workspaceRes.pathways.map((p) => ({
    id: `pathway-${p.id}`,
    label: p.title,
    hint: p.summary,
    href: `/app/clinical/pathways/${p.slug}`,
    source: "pathway",
  }));

  const drugHits: SearchItem[] = workspaceRes.drugs.map((d) => ({
    id: `drug-${d.id}`,
    label: d.generic_name,
    hint: d.drug_class,
    href: `/app/drugs/${d.slug}`,
    source: "drug",
  }));

  const toolHits: SearchItem[] = workspaceRes.tools.map((t) => ({
    id: `tool-${t.slug}`,
    label: `${t.short_name} · ${t.title}`,
    hint: "Psychiatry instrument",
    href:
      t.kind === "mse"
        ? "/app/tools/mse"
        : t.kind === "safety_plan"
          ? "/app/tools/safety-plan"
          : t.kind === "calculator"
            ? "/app/tools/calculators"
            : `/app/tools/scales/${t.slug}`,
    source: "tool",
  }));

  const knowledgeHits: SearchItem[] = workspaceRes.topics.map((t) => ({
    id: `topic-${t.id}`,
    label: t.title,
    hint: t.summary,
    href: `/app/knowledge/${t.slug}`,
    source: "knowledge",
  }));

  const noteHits: SearchItem[] = workspaceRes.notes.map((n) => ({
    id: `note-${n.id}`,
    label: n.title,
    hint: "Private note",
    href: "/app/workspace/notes",
    source: "note",
  }));

  const bookmarkHits: SearchItem[] = workspaceRes.bookmarks.map((b) => ({
    id: `bm-${b.id}`,
    label: b.label,
    hint: `Bookmark · ${bookmarkKindLabels[b.kind] ?? b.kind}`,
    href: bookmarkHref(b.kind, b.ref),
    source: "bookmark",
  }));

  const icdHits: SearchItem[] = icdRes.hits
    .filter((h) => h.key)
    .map((h) => ({
      id: `icd-${h.key}`,
      label: h.code ? `${h.code} · ${h.title}` : h.title,
      hint: "WHO ICD-11 (suggestion for verification)",
      href: `/app/icd/entity/${h.key}`,
      source: "icd11",
    }));

  return apiOk({
    query: q,
    icdAvailable: icdRes.ok,
    results: [...sectionHits, ...caseHits, ...pathwayHits, ...drugHits, ...toolHits, ...knowledgeHits, ...noteHits, ...bookmarkHits, ...icdHits],
  });
}
