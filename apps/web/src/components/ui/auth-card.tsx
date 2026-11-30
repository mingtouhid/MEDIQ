import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui/logo";

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="pt-safe pb-safe grid min-h-dvh lg:grid-cols-2">
      <main className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/" aria-label="MEDIQ home"><Logo /></Link>
          <h1 className="mt-8 text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <div className="mt-8 text-sm text-muted">{footer}</div>
        </div>
      </main>
      <aside aria-label="MEDIQ platform summary" className="hidden border-l border-border bg-surface lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
        <p className="text-xs font-semibold tracking-wide text-accent uppercase">Psychiatry-first</p>
        <p className="mt-3 max-w-md text-3xl font-semibold tracking-tight">Assess. Reason. Classify. Manage. Document. Master.</p>
        <p className="mt-4 max-w-md text-[15px] text-muted">One connected workspace for residents and specialists. Clinician-support software: you stay responsible for every clinical decision.</p>
      </aside>
    </div>
  );
}

export const inputClass =
  "block min-h-11 w-full rounded-lg border border-border-strong bg-surface px-3 text-[16px] placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm";
