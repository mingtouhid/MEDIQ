import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/me/export: the signed-in user's own data as JSON (DPDP right of access).
 * Every query runs as the user, so RLS limits it to their own rows.
 */
export async function GET() {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: { code: "preview_mode" } }, { status: 503 });
  const { data: c } = await supabase.auth.getClaims();
  const uid = c?.claims?.sub;
  if (!uid) return NextResponse.json({ error: { code: "unauthenticated" } }, { status: 401 });

  const [profile, preferences, roles, consents, notes, bookmarks, codingSessions, codingResults, requests, audit] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
    supabase.from("user_preferences").select("default_knowledge_mode, compact_density, confirm_before_ai, updated_at").eq("user_id", uid).maybeSingle(),
    supabase.from("user_roles").select("role_key, granted_at").eq("user_id", uid),
    supabase.from("consents").select("purpose, version, granted, recorded_at").eq("user_id", uid),
    supabase.from("notes").select("id, title, body, created_at, updated_at"),
    supabase.from("bookmarks").select("kind, ref, label, created_at"),
    supabase.from("icd_coding_sessions").select("id, release_id, language, title, notes, created_at, updated_at"),
    supabase.from("icd_coding_results").select("session_id, release_id, entity_key, code, title, postcoordination, cluster_code, clinician_verified, created_at"),
    supabase.from("data_requests").select("kind, status, created_at, resolved_at").eq("user_id", uid),
    supabase.from("audit_events").select("occurred_at, action, resource_type").eq("actor_id", uid).order("occurred_at", { ascending: false }).limit(1000),
  ]);
  await supabase.rpc("create_data_request", { p_kind: "export", p_reason: null });

  const body = {
    exported_at: new Date().toISOString(),
    account: { id: uid, email: c?.claims?.email ?? null },
    profile: profile.data,
    preferences: preferences.data,
    roles: roles.data ?? [],
    consents: consents.data ?? [],
    notes: notes.data ?? [],
    bookmarks: bookmarks.data ?? [],
    icd_coding_sessions: codingSessions.data ?? [],
    icd_coding_results: codingResults.data ?? [],
    data_requests: requests.data ?? [],
    activity_log: audit.data ?? [],
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mediq-my-data-${body.exported_at.slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
