# Architecture decision records

Format: decision · alternatives · why · consequences. Status of all: **Accepted** (2026-11-25) unless noted.

## ADR-001 Modular monolith in a pnpm workspace
Alternatives: polyrepo, early microservices. Why: the brief asks for a modular monolith; one deployable keeps ops simple.
Consequence: domain packages (`packages/*`) are added as modules gain real logic (M2+).

## ADR-002 Domain logic in Node route handlers / server actions, not Supabase Edge Functions
Why: one runtime, portable, testable. Edge Functions stay available for database webhooks.

## ADR-003 Versioned REST `/api/v1` with Zod schemas as the contract
Alternatives: tRPC, GraphQL. Why: matches the brief; OpenAPI can be generated from Zod. M1 uses server actions only; `/api/v1` arrives with the first external consumer.

## ADR-004 Supabase Auth with publishable keys and `getClaims()`
Why: legacy JWT secret/keys are being retired; `getClaims()` verifies the JWT signature. The web app never holds the secret key; `src/lib/env.ts` refuses to start if one is put in a public variable.

## ADR-005 Postgres-backed job queue (decision deferred to M3)

## ADR-006 PWA with Serwist (configurator mode)
`next build && serwist build`. Only static assets, icons and `/offline` are precached. Every private route, RSC payload, navigation and Supabase call is **NetworkOnly**. Updates wait for the user ("Update" prompt). Sign-out clears runtime caches and sends `Clear-Site-Data`.

## ADR-007 WHO ICD-API: cloud API in development, self-hosted container later (M2)

## ADR-008 De-identification gate before any external AI call (M3)

## ADR-009 Data stays in India where possible (Supabase `ap-south-1`)

## ADR-010 Free tiers during development (product-owner decision, 2026-11-25)
Decision: GitHub (free) and Supabase **Free** plan during the build. Consequences: no automatic backups (mitigated by the nightly `pg_dump` workflow), pausing after inactivity, 500 MB database. Only synthetic/test data until a paid plan is in place. Revisit before the pilot.

## ADR-011 Browser-reachable tables in `public`; privileged helpers in `private`
Supersedes the per-domain-schema idea in the discovery report for now: exposing extra schemas adds API configuration with no security gain because RLS is the boundary. SECURITY DEFINER functions live in the non-exposed `private` schema with `search_path = ''`. An event trigger switches RLS on for any new `public` table.

## ADR-012 Cache Components off for now
Almost every `/app` route is private and per-user, so all are `force-dynamic` with `no-store`. Revisit for public knowledge pages in M2.

## ADR-013 MFA-gated privileged permissions
Permissions from `faculty_editor`, `organization_admin` and `platform_admin` count only when the session's JWT has `aal = aal2`. Enforced in `private.has_permission()`, not in the UI.

## ADR-014 Public Supabase settings compiled in as defaults (2026-11-25)
The Supabase URL and **publishable** key are public by design (they ship to every browser anyway; RLS protects data).
They are now defaults in `apps/web/src/lib/env.ts`, so a fresh deploy works without configuring the host.
Hosting variables still override them; `NEXT_PUBLIC_MEDIQ_PREVIEW=1` forces preview mode. The secret / service-role key
is still never used by the web app. `NEXT_PUBLIC_SITE_URL` falls back to Vercel's `VERCEL_PROJECT_PRODUCTION_URL`.

## ADR-015 ICD-11 via a server-side client; WHO test server until credentials exist (2026-11-25)
`apps/web/src/lib/icd/client.ts` calls the WHO ICD-API v2 from the server only. Without `ICD_CLIENT_ID` /
`ICD_CLIENT_SECRET` it uses WHO's open development server and every ICD screen says so ("Development data").
With credentials (server-side env on the host, never `NEXT_PUBLIC_`) it uses `id.who.int` with OAuth client
credentials, token cached until 5 minutes before expiry. Responses are public WHO content, cached for 24 h.
WHO text is shown unaltered (CC BY-ND 3.0 IGO); only highlight markup is removed. Entity ids are validated
(digits plus the `/unspecified` or `/other` residual) before any request is made.
