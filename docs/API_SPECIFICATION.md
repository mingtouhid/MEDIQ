# MEDIQ — API Specification (`/api/v1`)

**Contract Status:** Baseline conventions defined ([ADR-003](architecture-decisions.md)); M1 routes use Server Actions + `/api/v1/health` and `/api/v1/me/export`, expanding incrementally per module.

---

## 1. Conventions & Envelope

- **Base path:** `/api/v1/...`
- **Transport & Caching:** HTTPS only; all authenticated endpoints emit `Cache-Control: private, no-store` and run server-side with cookie-bound Supabase SSR clients (RLS enforced).
- **Validation:** Every request body, path param, and query param is validated with `zod`.
- **Request Tracing:** Every response includes `metadata.requestId` (UUID) and `metadata.timestamp` (ISO-8601 UTC).

### Standard JSON Envelope (for new `/api/v1/*` endpoints)
```json
{
  "success": true,
  "data": {},
  "error": null,
  "metadata": {
    "requestId": "uuid",
    "timestamp": "2026-11-28T14:50:00.000Z",
    "version": "v1"
  }
}
```

Error shape (`success: false`, `data: null`):
```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "validation_error | unauthenticated | forbidden | not_found | rate_limited | upstream_unavailable | internal_error",
    "message": "Human-readable explanation without internal stack traces or PHI",
    "details": []
  },
  "metadata": {
    "requestId": "uuid",
    "timestamp": "2026-11-28T14:50:00.000Z",
    "version": "v1"
  }
}
```

### Standard HTTP Codes
- `200 OK` / `201 Created` — valid read or write
- `400 Bad Request` — Zod schema validation failure
- `401 Unauthorized` — missing/invalid Supabase JWT (`getClaims()`)
- `403 Forbidden` — authenticated user lacks permission or MFA `aal2`
- `404 Not Found` — entity missing or hidden by RLS
- `429 Too Many Requests` — rate limit exceeded
- `503 Service Unavailable` — preview mode (no backend) or WHO/AI upstream outage

---

## 2. Implemented Endpoints (Current Codebase)

| Method & Path | Auth | Purpose | Source |
| --- | --- | --- | --- |
| `GET /api/v1/health` | Public | Returns `{ status, version, database, icd: { source, release } }` (no secrets/PII) | [health/route.ts](../apps/web/src/app/api/v1/health/route.ts) |
| `GET /api/v1/me/export` | Signed-in user | Exports own profile, preferences, roles, consents, notes, bookmarks, ICD coding sessions/results, data requests, and activity log | [export/route.ts](../apps/web/src/app/api/v1/me/export/route.ts) |
| `GET /api/v1/search` | Signed-in / Preview | Native deterministic search across app sections, published Knowledge topics, private notes/bookmarks, and WHO ICD-11 | [search/route.ts](../apps/web/src/app/api/v1/search/route.ts) |
| `GET /api/v1/icd/releases` | Signed-in / Preview | Lists supported WHO ICD-11 releases (`2026-01`, `2025-01`, `2024-01`) and active API source | [releases/route.ts](../apps/web/src/app/api/v1/icd/releases/route.ts) |
| `GET /api/v1/icd/search` | Signed-in / Preview | Searches WHO ICD-11 MMS by query and release | [icd/search/route.ts](../apps/web/src/app/api/v1/icd/search/route.ts) |
| `GET /api/v1/icd/entity/[...key]` | Signed-in / Preview | Retrieves MMS entity details, inclusions, exclusions, Foundation diagnostic criteria, and postcoordination axes | [icd/entity/route.ts](../apps/web/src/app/api/v1/icd/entity/[...key]/route.ts) |
| `GET /api/v1/icd/foundation/[id]` | Signed-in / Preview | Retrieves WHO Foundation Component entity details and diagnostic requirements | [foundation/route.ts](../apps/web/src/app/api/v1/icd/foundation/[id]/route.ts) |
| `POST /api/v1/icd/validate` | Signed-in / Preview | Validates a postcoordinated code cluster against WHO `codeinfo` | [validate/route.ts](../apps/web/src/app/api/v1/icd/validate/route.ts) |
| `GET /api/v1/icd/ect/[[...path]]` | Signed-in / Preview | Allowlisted read-only server proxy for `@whoicd/icd11ect` (keeps WHO credentials server-side) | [ect/route.ts](../apps/web/src/app/api/v1/icd/ect/[[...path]]/route.ts) |
| `GET /api/v1/knowledge/topics` | Signed-in / Preview | Lists/searches published Psychiatry topics (`tsvector`) and 24 taxonomy categories | [topics/route.ts](../apps/web/src/app/api/v1/knowledge/topics/route.ts) |
| `GET /api/v1/knowledge/topics/[slug]` | Signed-in | Returns a published topic with Clinical/Academic sections and citations | [topics/[slug]/route.ts](../apps/web/src/app/api/v1/knowledge/topics/[slug]/route.ts) |
| `GET / POST /api/v1/clinical/cases` | Signed-in (`clinical.use`) | Lists own clinical cases or creates a de-identified intake with explicit 5-state findings | [clinical/cases/route.ts](../apps/web/src/app/api/v1/clinical/cases/route.ts) |
| `GET / PATCH / DELETE /api/v1/clinical/cases/[id]` | Signed-in (`clinical.use`) | Reads case workspace + live Layer 1 safety rules, updates de-identified fields, or deletes case | [cases/[id]/route.ts](../apps/web/src/app/api/v1/clinical/cases/[id]/route.ts) |
| `POST /api/v1/clinical/cases/[id]/{analyse,differential,formulation,document}` | Signed-in (`clinical.use`) | Runs `mediq-intelligence` (PII gate -> Layer 1 rules -> Layer 2 RAG/WHO -> Layer 3 provider with no-silent-downgrade -> citation verification) | [api-helpers.ts](../apps/web/src/lib/clinical/api-helpers.ts) |
| `GET /api/v1/clinical/pathways` & `/[slug]` | Signed-in | Returns specialist-published Psychiatry clinical pathways (never drafts) | [pathways/route.ts](../apps/web/src/app/api/v1/clinical/pathways/route.ts) |
| `GET /api/v1/ai/usage` | Signed-in | Returns caller's own `ai_runs` audit entries and token/cost totals | [ai/usage/route.ts](../apps/web/src/app/api/v1/ai/usage/route.ts) |
| `GET /api/v1/drugs` & `/[slug]` | Signed-in / Preview | Lists/searches published Psychiatry drug monographs across 10 categories and retrieves full details | [drugs/route.ts](../apps/web/src/app/api/v1/drugs/route.ts) |
| `POST /api/v1/drugs/safety-check` | Signed-in | Runs deterministic rule engine across duplicate therapy, interactions, QTc, serotonergic burden, ACB and organ caps | [safety-check/route.ts](../apps/web/src/app/api/v1/drugs/safety-check/route.ts) |
| `GET /api/v1/tools` & `POST /scales/[slug]/score`, `POST /calculators/[slug]` | Signed-in | Deterministic rating-scale scoring (`scale_sessions`) and 9 tested medical calculators | [tools/route.ts](../apps/web/src/app/api/v1/tools/route.ts) |
| `GET /api/v1/questions` & `POST /questions/[id]/attempt` | Signed-in | Server-graded MCQ/vignette engine (`submit_mcq_attempt` RPC + automatic Incorrect Notebook capture) | [questions/route.ts](../apps/web/src/app/api/v1/questions/route.ts) |
| `GET / POST /api/v1/viva/sessions` & `POST /sessions/[id]/turn` | Signed-in | Adaptive Viva/OSCE/Short/Long case simulator evaluated via `mediq-intelligence` (`viva_examine`) | [viva/sessions/route.ts](../apps/web/src/app/api/v1/viva/sessions/route.ts) |

*Note:* Existing M1 UI mutations (`signInWithPassword`, `sendMagicLink`, `signUp`, `completeOnboarding`, `updateProfile`, `requestErasure`, `createNote`, `deleteNote`) currently execute via Next.js Server Actions.

---

## 3. Planned Endpoint Catalog (Implemented Per Milestone)

### Phase 1 Close-out & Universal Search
- `GET /api/v1/profile`, `PATCH /api/v1/profile` — read/update self-editable profile fields
- `GET /api/v1/preferences`, `PATCH /api/v1/preferences` — read/update `user_preferences`
- `GET /api/v1/search?q=...` — unified non-generative search across ICD-11, Knowledge topics, and user Workspace notes/bookmarks (intent-classified before any LLM call)

### Phase 2 — ICD-11 & Knowledge
- `GET /api/v1/icd/search?q=&release=&language=` — WHO ICD-11 MMS search
- `GET /api/v1/icd/entity/:key` — entity details, inclusions, exclusions, coding notes
- `GET /api/v1/icd/hierarchy/:key` — parent/child traversal
- `GET /api/v1/icd/releases` — supported WHO ICD-11 releases & languages
- `POST /api/v1/icd/validate` — validates code + release + structured postcoordination
- `POST /api/v1/icd/postcoordination` — builds/saves structured postcoordination coding result
- `GET /api/v1/knowledge/topics` — filter by specialty, category, search query (FTS)
- `GET /api/v1/knowledge/topics/:slug?mode=clinical|academic` — topic sections, linked ICD codes, citations
- `GET /api/v1/knowledge/search` — Postgres `tsvector` + ranking
- `GET /api/v1/knowledge/references/:id` — verified bibliographic metadata & licence

### Phase 3 — Clinical Cases & AI Gateway
- `POST /api/v1/clinical/cases`, `GET /api/v1/clinical/cases`, `GET /api/v1/clinical/cases/:id`, `PATCH /api/v1/clinical/cases/:id`
- `POST /api/v1/clinical/cases/:id/analyse` — extraction, missing-info detection, red-flag screening
- `POST /api/v1/clinical/cases/:id/differential` — ranked non-definitive differential + evidence
- `POST /api/v1/clinical/cases/:id/formulation` — biopsychosocial/clinical formulation
- `POST /api/v1/clinical/cases/:id/document` — editable draft generation (`status = 'draft'`)
- `POST /api/v1/ai/chat`, `POST /api/v1/ai/clinical-analysis`, `POST /api/v1/ai/explain`, `POST /api/v1/ai/research`, `GET /api/v1/ai/usage`

### Phase 4 — Pharmacology & Learning
- `GET /api/v1/drugs`, `GET /api/v1/drugs/:slug`
- `POST /api/v1/drugs/interactions` — deterministic rule-based interaction check
- `POST /api/v1/drugs/dose-check` — deterministic adult/renal/hepatic dosing bounds
- `GET /api/v1/tools`, `POST /api/v1/tools/scales/:slug/score`, `POST /api/v1/tools/calculators/:slug`
- `GET /api/v1/learning/topics`, `GET /api/v1/questions`, `POST /api/v1/questions/:id/attempt`
- `POST /api/v1/viva/sessions`, `POST /api/v1/viva/sessions/:id/turn`

---

## 4. Security, Idempotency & Rate Limiting Rules
- **Idempotency:** Write endpoints prone to mobile retries (`/clinical/cases/:id/analyse`, `/ai/*`, `/data_requests`) accept an `Idempotency-Key` header or enforce DB uniqueness.
- **Rate Limits:** Per-user sliding-window limits on `/api/v1/icd/*`, `/api/v1/search`, `/api/v1/ai/*`, and auth routes.
- **Authorization:** Never infer ownership or roles from request bodies; derive `user_id` strictly from verified Supabase JWT claims (`sub`) and session assurance level (`aal`).
