import Link from "next/link";
import { Stethoscope, ListTree, GraduationCap, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { buttonClass } from "@/components/ui/button";

const pillars = [
  { icon: Stethoscope, title: "Clinical intelligence", text: "Structured case reasoning, missing-information checks and differential diagnosis with evidence for and against." },
  { icon: ListTree, title: "ICD-11 built in", text: "Official WHO ICD-11 search, entity details and coding, with release context on every result." },
  { icon: GraduationCap, title: "Specialist learning", text: "Clinical and academic topic modes, MCQs, viva practice and spaced revision for residents." },
  { icon: ShieldCheck, title: "Safety first", text: "Clinician stays responsible. Uncertainty is shown, sources are cited, and nothing is auto-signed." },
];

export default function Landing() {
  return (
    <div className="pt-safe pb-safe min-h-dvh">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link href="/auth/sign-in" className={buttonClass("ghost")}>Sign in</Link>
          <Link href="/auth/sign-up" className={buttonClass("primary", "hidden sm:inline-flex")}>Create account</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 sm:px-6">
        <section className="py-14 sm:py-20 lg:py-28">
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">Psychiatry-first · for residents and specialists</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">One case. Complete intelligence.</h1>
          <p className="mt-5 max-w-2xl text-base text-muted sm:text-lg">Assess, reason, classify, manage, document and learn from the same clinical problem, in one calm workspace that works on your phone, tablet and desktop.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/auth/sign-up" className={buttonClass("primary", "h-12 px-6 text-base")}>Get started</Link>
            <Link href="/app" className={buttonClass("secondary", "h-12 px-6 text-base")}>Open the app</Link>
          </div>
        </section>
        <section className="grid gap-4 pb-16 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((p) => (
            <div key={p.title} className="rounded-2xl border border-border bg-surface p-6">
              <p.icon aria-hidden className="size-6 text-accent" />
              <h2 className="mt-4 text-base font-semibold">{p.title}</h2>
              <p className="mt-1.5 text-sm text-muted">{p.text}</p>
            </div>
          ))}
        </section>
        <footer className="border-t border-border py-8 text-xs text-muted">
          MEDIQ is clinician-support and learning software. It does not diagnose, prescribe or replace clinical judgement. · <Link className="underline" href="/privacy">Privacy</Link>
        </footer>
      </main>
    </div>
  );
}
