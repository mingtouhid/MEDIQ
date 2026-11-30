import { NextResponse, type NextRequest } from "next/server";
import { API_RATE_LIMITS, enforceApiRateLimit } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/me/export: the signed-in user's own data as JSON (DPDP right of access).
 * Every query runs as the user, so RLS limits it to their own rows.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: { code: "preview_mode" } }, { status: 503 });
  const { data: c } = await supabase.auth.getClaims();
  const uid = c?.claims?.sub;
  if (!uid) return NextResponse.json({ error: { code: "unauthenticated" } }, { status: 401 });

  const limited = enforceApiRateLimit(request, API_RATE_LIMITS.dataExport, uid);
  if (!limited.ok) return limited.response;

  const [
    profile,
    preferences,
    roles,
    consents,
    notes,
    bookmarks,
    codingSessions,
    codingResults,
    clinicalCases,
    caseFindings,
    caseDifferentials,
    caseInvestigations,
    casePlans,
    clinicalDocuments,
    aiSessions,
    aiRuns,
    aiFeedback,
    scaleSessions,
    userAttempts,
    learningTopics,
    revisionItems,
    vivaSessions,
    vivaTurns,
    learningGoals,
    requests,
    audit,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
    supabase.from("user_preferences").select("default_knowledge_mode, compact_density, confirm_before_ai, updated_at").eq("user_id", uid).maybeSingle(),
    supabase.from("user_roles").select("role_key, granted_at").eq("user_id", uid),
    supabase.from("consents").select("purpose, version, granted, recorded_at").eq("user_id", uid),
    supabase.from("notes").select("id, title, body, created_at, updated_at"),
    supabase.from("bookmarks").select("kind, ref, label, created_at"),
    supabase.from("icd_coding_sessions").select("id, case_id, release_id, language, title, notes, created_at, updated_at"),
    supabase.from("icd_coding_results").select("session_id, release_id, entity_key, code, title, postcoordination, cluster_code, clinician_verified, created_at"),
    supabase.from("clinical_cases").select("id, specialty_slug, title, care_setting, age_band, sex_at_birth, chief_complaint, narrative, structured_intake, problem_representation, formulation_summary, follow_up_questions, icd_suggestions, status, created_at, updated_at"),
    supabase.from("case_findings").select("case_id, domain, label, state, provenance, evidence_excerpt, clinician_confirmed, created_at"),
    supabase.from("case_differentials").select("case_id, category, diagnosis_name, icd_code, urgency, clinician_status, provenance, created_at"),
    supabase.from("case_investigations").select("case_id, name, category, urgency, status, result_summary, provenance, created_at"),
    supabase.from("case_management_plans").select("case_id, category, title, consideration_text, precautions, clinician_decision, provenance, created_at"),
    supabase.from("clinical_documents").select("id, case_id, doc_type, title, content_markdown, status, version, accepted_at, created_at"),
    supabase.from("ai_sessions").select("id, case_id, workflow, title, created_at"),
    supabase.from("ai_runs").select("id, case_id, workflow, risk_level, model_registry_id, status, redactions_applied, input_tokens, output_tokens, estimated_cost_usd, created_at"),
    supabase.from("ai_feedback").select("run_id, rating, comment, created_at"),
    supabase.from("scale_sessions").select("id, case_id, tool_slug, title, raw_score, max_score, severity_band, interpretation, notes, assessed_at"),
    supabase.from("user_attempts").select("question_id, selected_option_id, is_correct, duration_seconds, mode, created_at"),
    supabase.from("learning_topics").select("topic_id, completed, time_spent_seconds, confidence_level, last_studied_at"),
    supabase.from("revision_items").select("id, source_kind, front_prompt, back_answer, interval_days, repetitions, due_at"),
    supabase.from("viva_sessions").select("id, mode, category_slug, title, status, overall_rubric, started_at, completed_at"),
    supabase.from("viva_turns").select("session_id, turn_index, speaker, content, rubric_scores, created_at"),
    supabase.from("learning_goals").select("id, title, target_questions_wk, target_date, is_completed, created_at"),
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
    clinical_cases: clinicalCases.data ?? [],
    case_findings: caseFindings.data ?? [],
    case_differentials: caseDifferentials.data ?? [],
    case_investigations: caseInvestigations.data ?? [],
    case_management_plans: casePlans.data ?? [],
    clinical_documents: clinicalDocuments.data ?? [],
    ai_sessions: aiSessions.data ?? [],
    ai_runs: aiRuns.data ?? [],
    ai_feedback: aiFeedback.data ?? [],
    scale_sessions: scaleSessions.data ?? [],
    user_attempts: userAttempts.data ?? [],
    learning_topics: learningTopics.data ?? [],
    revision_items: revisionItems.data ?? [],
    viva_sessions: vivaSessions.data ?? [],
    viva_turns: vivaTurns.data ?? [],
    learning_goals: learningGoals.data ?? [],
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
