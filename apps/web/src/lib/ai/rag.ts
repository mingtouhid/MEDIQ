import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { searchIcd, type IcdSearchHit } from "@/lib/icd/client";
import type { SuppliedContextSource } from "./schemas";

export type RetrievedKnowledgeChunk = {
  id: string;
  source_kind: string;
  topic_id: string | null;
  pathway_id: string | null;
  reference_id: string | null;
  source_title: string;
  publisher: string;
  source_type: string;
  publication_year: number | null;
  review_date: string | null;
  version_num: number;
  licence: string;
  chunk_text: string;
  rank: number;
};

export type RetrievedPublishedPathway = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  severity_tier: string;
  current_version: number;
  next_review_at: string | null;
};

export type RagRetrievalResult = {
  chunks: RetrievedKnowledgeChunk[];
  pathways: RetrievedPublishedPathway[];
  icdHits: IcdSearchHit[];
  suppliedSources: Map<string, SuppliedContextSource>;
};

/**
 * Layer 2 Curated Knowledge, Approved Pathways & WHO ICD-11 Retrieval (Blueprint §19, §21).
 * Uses caller's authenticated Supabase client so RLS strictly excludes unpublished drafts.
 */
export async function retrieveClinicalContext(params: {
  supabase: SupabaseClient;
  query: string;
  specialtySlug?: string;
  icdQueries: string[];
  pathwaySlugs: string[];
}): Promise<RagRetrievalResult> {
  const cleanQuery = params.query.replace(/[^\w\s-]/g, " ").trim().slice(0, 220) || "psychiatry";
  const specialty = params.specialtySlug || "psychiatry";

  const chunksPromise = params.supabase.rpc("match_knowledge_chunks", {
    p_query: cleanQuery,
    p_specialty: specialty,
    p_limit: 8,
  });

  const pathwaysPromise =
    params.pathwaySlugs.length > 0
      ? params.supabase
          .from("clinical_pathways")
          .select("id, slug, title, summary, severity_tier, current_version, next_review_at")
          .eq("status", "published")
          .in("slug", params.pathwaySlugs.slice(0, 6))
      : params.supabase
          .from("clinical_pathways")
          .select("id, slug, title, summary, severity_tier, current_version, next_review_at")
          .eq("status", "published")
          .limit(4);

  const icdTerms = params.icdQueries.slice(0, 3);
  const icdPromise = Promise.all(
    icdTerms.map((term) => searchIcd(term, 4).catch(() => [] as IcdSearchHit[])),
  ).then((lists) => {
    const seen = new Set<string>();
    const combined: IcdSearchHit[] = [];
    for (const hit of lists.flat()) {
      const k = hit.key ?? hit.uri;
      if (!seen.has(k)) {
        seen.add(k);
        combined.push(hit);
      }
    }
    return combined.slice(0, 10);
  });

  const [{ data: chunkRows }, { data: pathwayRows }, icdHits] = await Promise.all([
    chunksPromise,
    pathwaysPromise,
    icdPromise,
  ]);

  const chunks = (chunkRows ?? []) as RetrievedKnowledgeChunk[];
  const pathways = (pathwayRows ?? []) as RetrievedPublishedPathway[];
  const suppliedSources = new Map<string, SuppliedContextSource>();

  for (const ch of chunks) {
    suppliedSources.set(`chunk:${ch.id}`, {
      id: `chunk:${ch.id}`,
      chunkId: ch.id,
      referenceId: ch.reference_id ?? undefined,
      sourceTitle: `${ch.source_title} (${ch.publisher})`,
      sourceType: "knowledge_chunk",
      sourceUri: ch.topic_id ? `/app/knowledge` : ch.pathway_id ? `/app/clinical/pathways` : undefined,
    });
  }

  for (const pw of pathways) {
    suppliedSources.set(`pathway:${pw.id}`, {
      id: `pathway:${pw.id}`,
      sourceTitle: `MEDIQ Pathway: ${pw.title} (v${pw.current_version})`,
      sourceType: "pathway",
      sourceUri: `/app/clinical/pathways/${pw.slug}`,
    });
  }

  for (const hit of icdHits) {
    if (!hit.key) continue;
    suppliedSources.set(`icd:${hit.key}`, {
      id: `icd:${hit.key}`,
      sourceTitle: hit.code ? `WHO ICD-11 ${hit.code} · ${hit.title}` : `WHO ICD-11 · ${hit.title}`,
      sourceType: "who_icd11",
      sourceUri: `/app/icd/entity/${hit.key}`,
    });
  }

  return { chunks, pathways, icdHits, suppliedSources };
}
