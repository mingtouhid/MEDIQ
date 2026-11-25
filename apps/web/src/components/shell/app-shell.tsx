import type { ReactNode } from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import { Sidebar, Rail, BottomNav } from "@/components/shell/nav";
import { CommandBar } from "@/components/shell/command-bar";
import { UserMenu } from "@/components/shell/user-menu";
import { NetworkStatus } from "@/components/pwa/network-status";
import { Logo } from "@/components/ui/logo";
import type { Viewer } from "@/lib/auth";

/**
 * Responsive application shell.
 *   < 768px   phone:   top bar + bottom navigation (4 destinations + More)
 *   768-1279  tablet / small laptop: icon rail with labels
 *   >= 1280   laptop / desktop: full sidebar
 *   >= 1680   wide desktop: wider content area; pages may add a context column
 */
export function AppShell({ viewer, showAdmin, children }: { viewer: Viewer; showAdmin: boolean; children: ReactNode }) {
  const preview = viewer.mode === "preview";
  const name = viewer.mode === "signed-in" ? viewer.displayName : "Preview user";
  const email = viewer.mode === "signed-in" ? viewer.email : null;

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">
        Skip to content
      </a>
      <Sidebar showAdmin={showAdmin} />
      <Rail showAdmin={showAdmin} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="pt-safe sticky top-0 z-20 border-b border-border bg-bg/90 backdrop-blur">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <Link href="/app" className="md:hidden" aria-label="MEDIQ home"><Logo /></Link>
            <div className="flex flex-1 justify-end md:justify-start"><CommandBar /></div>
            <UserMenu name={name} email={email} preview={preview} />
          </div>
          <NetworkStatus />
          {preview && (
            <div className="flex items-start gap-2 border-t border-border bg-accent-soft px-4 py-2 text-xs text-accent-strong sm:px-6 lg:px-8">
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              <p>Preview mode: no Supabase project is connected, so sign-in and saving are off. No data is stored.</p>
            </div>
          )}
        </header>
        <main id="main" className="mb-bottom-nav flex-1 md:mb-0">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8 3xl:max-w-[1600px]">
            {children}
          </div>
        </main>
      </div>
      <BottomNav showAdmin={showAdmin} />
    </div>
  );
}
