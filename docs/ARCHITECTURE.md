# MEDIQ — System Architecture

**Pattern:** Modular Monolith ([ADR-001](architecture-decisions.md))  
**Runtime:** Next.js 16 App Router (Node 22) + Supabase PostgreSQL 17 (`ap-south-1`)

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
  User["Clinician / Editor / Admin Browser (PWA)"]
  SW["Serwist Service Worker (Static shell only; /app, /api, Supabase = NetworkOnly)"]
  Proxy["Next.js src/proxy.ts (JWT getClaims refresh & convenience redirects)"]
  App["Next.js 16 App Router (SSR / Server Actions / /api/v1/*)"]

  subgraph DomainModules["Logical Domain Modules (apps/web/src/lib -> packages/*)"]
    AuthDAL["Identity & Auth DAL (auth.ts)"]
    WorkspaceSvc["Workspace Service (notes, bookmarks, preferences)"]
    IcdSvc["ICD-11 Service (lib/icd/client.ts + coding sessions)"]
    KnowSvc["Knowledge & Editorial Service (topics, FTS, citations)"]
    ClinSvc["Clinical Case & Pathway Service (deterministic rules + workflows)"]
    ToolSvc["Deterministic Tools & Pharmacology Engine"]
    LearnSvc["Learning & Viva Service"]
    AIGW["mediq-intelligence AI Gateway (de-id, router, RAG, validator)"]
  end

  SupaAuth["Supabase Auth (Email, TOTP MFA aal2)"]
  SupaPG[("Supabase Postgres 17 (public RLS + private SECURITY DEFINER + pgvector)")]
  WHO["WHO ICD-11 API v2 (id.who.int / OAuth2)"]
  LLMs["External LLM Providers (multi-provider adapters)"]

  User <--> SW
  User --> Proxy --> App
  App --> DomainModules
  AuthDAL <--> SupaAuth
  DomainModules <--> SupaPG
  IcdSvc <--> WHO
  AIGW --> SupaPG
  AIGW <--> LLMs
```

---

## 2. Frontend & PWA Architecture

### 2.1 Route Architecture (`apps/web/src/app`)
- **Public / Auth routes:** `/` (landing), `/privacy`, `/offline`, `/auth/sign-in`, `/auth/sign-up`, `/auth/callback`, `/auth/mfa`, `/auth/sign-out`.
- **Onboarding route:** `/onboarding` (required until `profiles.onboarded_at` is set).
- **Authenticated workspace (`/app/*`, `force-dynamic`, `private, no-store`):**
  - `/app` — Dashboard with specialty context panel (`3xl` breakpoint).
  - `/app/workspace`, `/app/workspace/notes`, `/app/workspace/bookmarks` — Private user workspace.
  - `/app/icd`, `/app/icd/entity/[...key]` — WHO ICD-11 search & entity detail.
  - `/app/knowledge`, `/app/knowledge/[slug]` — Curated Psychiatry library (Clinical / Academic toggle).
  - `/app/clinical`, `/app/clinical/new`, `/app/clinical/cases/[id]`, `/app/clinical/pathways` — Case solver & pathways (M3).
  - `/app/tools`, `/app/drugs`, `/app/learn`, `/app/research` — Toolkit, pharmacology, learning, research (M4+).
  - `/app/settings/profile`, `/app/settings/preferences`, `/app/settings/security`, `/app/settings/privacy` — Account, MFA, DPDP data controls.
- **Administration (`/admin/*`, server-gated `aal2` + DB permission):**
  - `/admin` (audit log), `/admin/users` (roles & DPDP requests), `/admin/content` (editorial review), `/admin/ai-models` (model registry, M3).

### 2.2 Responsive Layout Breakpoints
- `< 768 px` (phone, verified at `390 px`): sticky top bar + fixed bottom nav (4 primary items + `More` drawer).
- `768–1279 px` (tablet, verified at `820 px`): compact `96 px` icon rail with labels.
- `>= 1280 px` (laptop/desktop, verified at `1366 px`): `256 px` persistent sidebar.
- `>= 1680 px` (`3xl` wide desktop, verified at `1920 px`): expanded content width (`1600 px`) + contextual right column.

### 2.3 Caching & Offline Safety ([ADR-006](architecture-decisions.md))
- Precached only: static shell assets, icons, and `/offline`.
- `NetworkOnly` enforced in [sw.ts](../apps/web/src/app/sw.ts) for `/app/*`, `/admin/*`, `/onboarding`, `/auth/*`, `/api/*`, `*.supabase.co`, `*.supabase.in`, RSC payloads, and document navigations.
- Sign-out executes `clearPrivateCaches()` (`caches.delete` + `sessionStorage.clear()`) and returns `Clear-Site-Data: "cache", "storage"`.

---

## 3. Backend Module & Service Boundaries

| Module | Location (Current / Target) | Responsibility | Auth / DB Boundary |
| --- | --- | --- | --- |
| **Auth & Identity DAL** | `apps/web/src/lib/auth.ts` | `getViewer()`, `requireViewer()`, `hasPermission()`, MFA check | Cookie-bound SSR Supabase client (`getClaims()`) |
| **Workspace** | `apps/web/src/app/app/workspace/*` -> `src/lib/workspace/` | Notes, bookmarks, saved diagnoses, case log | User RLS (`owner_id = auth.uid()`) |
| **ICD-11** | `apps/web/src/lib/icd/client.ts` | OAuth2 token cache, search, entity/hierarchy lookup, coding validation | Server-only WHO credentials; public cache + user coding sessions |
| **Knowledge & Editorial** | `src/lib/knowledge/` (M2) | Topic taxonomy, clinical/academic sections, FTS, citations, approval state | Published read for `authenticated`; edits/approvals gated by `content.edit` / `content.approve` (`aal2`) |
| **Clinical Intelligence** | `src/lib/clinical/` (M3) | Case intake, finding states/provenance, deterministic pathway rules, doc drafts | Strict owner-only RLS (`clinical_cases`) |
| **AI Gateway (`mediq-intelligence`)** | `src/lib/ai/` -> `services/ai-gateway` (M3) | De-identification, risk routing, RAG, provider adapters, schema + citation validation | Server-only secrets; never called directly from client components |
| **Tools & Pharmacology** | `src/lib/tools/`, `src/lib/drugs/` (M4) | Deterministic MSE, scales, calculators, drug interaction rules | 100% deterministic pure TypeScript + unit tests |
| **Admin & Governance** | `src/app/admin/*` | Audit viewer, role assignment, DPDP request resolution, content & model governance | `aal2` MFA + `private.has_permission()` |

---

## 4. `mediq-intelligence` Gateway Flow (Phase 3 Target)

```mermaid
sequenceDiagram
  autonumber
  participant C as Clinician UI
  participant API as /api/v1/clinical/*
  participant GW as mediq-intelligence
  participant DeID as PII / De-ID Guard
  participant Rules as Deterministic Rules & ICD
  participant RAG as Knowledge Retriever (pgvector + FTS)
  participant LLM as Evaluated Model Adapter
  participant Val as Schema & Citation Validator

  C->>API: Submit structured/free-text case
  API->>GW: Authenticated user + caseId
  GW->>DeID: Scan/strip direct identifiers
  GW->>Rules: Check red flags & clinical calculators
  GW->>RAG: Retrieve approved chunks + citations
  GW->>Rules: Query WHO ICD-11 API for candidate codes
  GW->>LLM: Route to workflow-evaluated model (versioned prompt)
  LLM-->>GW: Structured JSON (differentials, missing info, uncertainty)
  GW->>Val: Verify JSON schema, citation IDs, non-absent missing states
  Val-->>API: Validated draft output + provenance + citations
  API-->>C: Render clinician-reviewable output (never auto-confirmed)
```

---

## 5. Multi-Specialty Extensibility

- `profiles.specialty`, `topics.specialty_id`, `clinical_cases.specialty_id`, `clinical_pathways.specialty_id`, and `model_registry.permitted_workflows` parameterize specialty context without hardcoding Psychiatry into core auth, RLS, AI routing, or workspace schemas.
- Specialty-specific intake forms, MSE templates, rating scales, and pathway definitions register against typed domain registries keyed by specialty slug (`psychiatry` first, extensible to `internal-medicine`, `neurology`, etc.).
