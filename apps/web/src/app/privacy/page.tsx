import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export const metadata = { title: "Privacy & DPDP compliance notice" };

export default function Privacy() {
  return (
    <div className="pt-safe pb-safe mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <header>
        <nav aria-label="Breadcrumb">
          <Link href="/" aria-label="MEDIQ home">
            <Logo />
          </Link>
        </nav>
      </header>
      <main>
        <h1 className="mt-8 text-2xl font-semibold">Privacy, clinical safety &amp; DPDP notice</h1>
      <p
        role="note"
        className="mt-3 rounded-lg border border-warning/30 bg-accent-soft p-3.5 text-sm leading-relaxed text-accent-strong"
      >
        Pre-pilot disclosure pending final Indian privacy counsel sign-off under the Digital Personal Data Protection
        (DPDP) Act 2023 and DPDP Rules 2025 before real user cohorts or non-synthetic accounts are onboarded.
      </p>

      <div className="mt-6 space-y-5 text-sm leading-relaxed text-text">
        <section>
          <h2 className="text-base font-semibold">1. Personal data collected &amp; purpose limitation</h2>
          <p className="mt-1.5 text-muted">
            MEDIQ collects your email address, display name, self-selected clinical role(s), specialty, optional training
            year, optional institution, study interests, explicit consent records, workspace preferences, study analytics,
            and clinical reference notes/cases saved by you. Data is processed strictly for clinician education,
            anonymised case reasoning, and personal workflow organisation.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold">2. No identifiable patient data (ADR-008 anonymisation gate)</h2>
          <p className="mt-1.5 text-muted">
            Do not enter patient names, phone numbers, residential addresses, Aadhaar/PAN IDs, dates of birth, or
            hospital registration numbers (UHID/MRN). MEDIQ applies automatic server-side de-identification redaction
            before any anonymised clinical vignette leaves the platform for external AI processing.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold">3. Residency, Row Level Security &amp; device cache hygiene</h2>
          <p className="mt-1.5 text-muted">
            Data resides in Supabase PostgreSQL hosted in Mumbai, India (<code className="font-mono">ap-south-1</code>).
            Strict database Row Level Security isolates every clinician&apos;s notes, cases, differentials, clinical
            documents, viva sessions, scale sessions, and AI threads: platform administrators and faculty editors cannot
            read another clinician&apos;s clinical data. Private routes (<code className="font-mono">/app</code>,{" "}
            <code className="font-mono">/admin</code>, <code className="font-mono">/onboarding</code>,{" "}
            <code className="font-mono">/auth</code>) send <code className="font-mono">Cache-Control: private, no-store</code>{" "}
            and stay <code className="font-mono">NetworkOnly</code> in the service worker so shared clinical devices retain no
            offline clinical copies.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold">4. Data Principal rights &amp; clinical disclaimer</h2>
          <p className="mt-1.5 text-muted">
            Signed-in users can export all account and clinical data directly via{" "}
            <code className="font-mono">GET /api/v1/me/export</code> or submit an erasure/access request in{" "}
            <Link className="text-accent-strong underline underline-offset-4" href="/app/settings">
              Settings
            </Link>
            . MEDIQ is clinician-support and postgraduate training software — it is not a standalone autonomous diagnostic
            medical device; a qualified licensed psychiatrist or clinician must independently verify every classification,
            dose calculation, and safety recommendation.
          </p>
        </section>
      </div>
      </main>
    </div>
  );
}
