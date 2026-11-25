# MEDIQ: working rules

Product baseline: docs/brief/ (MEDIQ Product & Engineering Implementation Brief) and the discovery report.

## Stack
- pnpm workspace. App in `apps/web` (Next.js 16 App Router, React 19, Tailwind 4, Serwist 9). Next 16 renamed middleware to `src/proxy.ts`. Read `apps/web/node_modules/next/dist/docs/` before using unfamiliar Next APIs.
- Supabase (Postgres, Auth). Schema changes ONLY via new files in `supabase/migrations/` (never edit an applied migration).
- Commands: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:db`, `pnpm build`.

## Must always hold
1. Every table in `public` has RLS and policies; add isolation tests to `supabase/tests/` for each new table. `pnpm test:db` must pass.
2. SECURITY DEFINER functions live in schema `private`, with `set search_path = ''`.
3. Never use or reference the Supabase secret/service-role key in `apps/web`. Only `NEXT_PUBLIC_SUPABASE_URL` and the publishable key.
4. Private routes (`/app`, `/admin`, `/onboarding`, `/auth`, `/api`) are `force-dynamic`, `Cache-Control: no-store`, and NetworkOnly in `src/app/sw.ts`.
5. Scores, calculators, dose arithmetic and rule-based alerts: deterministic, unit-tested code. Never a language model.
6. Never invent clinical facts, ICD codes, doses, guidelines or citations. Unknown / not assessed / contradictory are distinct states, never "absent".
7. AI calls only through the future `mediq-intelligence` gateway, never from components.
8. Every UI change must work at 390, 820, 1366 and 1920 px widths, in light and dark, with no axe serious/critical issues.
9. Do not deploy to production, run destructive SQL, or change a shared database without explicit approval.
