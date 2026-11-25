"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, Settings, ShieldCheck, X } from "lucide-react";
import { primaryNav, mobilePrimaryKeys, isActive } from "@/config/navigation";
import { Logo } from "@/components/ui/logo";
import { cn } from "@/lib/cn";

/* Laptop and desktop (>= 1280px): full sidebar with labels and descriptions on hover. */
export function Sidebar({ showAdmin }: { showAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface xl:flex">
      <div className="flex h-16 items-center px-5">
        <Link href="/app" aria-label="MEDIQ home"><Logo /></Link>
      </div>
      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-2">
        <ul className="space-y-0.5">
          {primaryNav.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={item.description}
                  className={cn(
                    "flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                    active ? "bg-accent-soft text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-text",
                  )}
                >
                  <Icon aria-hidden className="size-[18px]" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-0.5 border-t border-border px-3 py-3">
        {showAdmin && (
          <Link href="/admin" className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted hover:bg-surface-2 hover:text-text">
            <ShieldCheck aria-hidden className="size-[18px]" /> Admin
          </Link>
        )}
        <Link
          href="/app/settings/profile"
          aria-current={pathname.startsWith("/app/settings") ? "page" : undefined}
          className={cn(
            "flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium",
            pathname.startsWith("/app/settings") ? "bg-accent-soft text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-text",
          )}
        >
          <Settings aria-hidden className="size-[18px]" /> Settings
        </Link>
      </div>
    </aside>
  );
}

/* Tablet and small laptop (768-1279px): compact icon rail with short labels. */
export function Rail({ showAdmin }: { showAdmin: boolean }) {
  const pathname = usePathname();
  const items = [...primaryNav, { key: "settings", label: "Settings", href: "/app/settings/profile", icon: Settings }];
  if (showAdmin) items.push({ key: "admin", label: "Admin", href: "/admin", icon: ShieldCheck });
  return (
    <aside className="sticky top-0 hidden h-dvh w-[96px] shrink-0 flex-col items-center border-r border-border bg-surface md:flex xl:hidden">
      <div className="flex h-16 items-center">
        <Link href="/app" aria-label="MEDIQ home"><Logo compact /></Link>
      </div>
      <nav aria-label="Primary" className="w-full flex-1 overflow-y-auto px-2 pb-3">
        <ul className="space-y-1">
          {items.map((item) => {
            const active = item.key === "settings" ? pathname.startsWith("/app/settings") : isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[11px] font-medium leading-tight tracking-tight",
                    active ? "bg-accent-soft text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-text",
                  )}
                >
                  <Icon aria-hidden className="size-5" />
                  <span className="max-w-full truncate">{item.label === "My Workspace" ? "Workspace" : item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}

/* Phones (< 768px): bottom bar with four destinations and "More". */
export function BottomNav({ showAdmin }: { showAdmin: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const primary = primaryNav.filter((i) => (mobilePrimaryKeys as readonly string[]).includes(i.key));
  const rest = primaryNav.filter((i) => !(mobilePrimaryKeys as readonly string[]).includes(i.key));
  const moreActive = rest.some((i) => isActive(pathname, i.href)) || pathname.startsWith("/app/settings");

  return (
    <>
      <nav
        aria-label="Primary"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur md:hidden"
      >
        <ul className="grid h-[var(--nav-h)] grid-cols-5">
          {primary.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium", active ? "text-accent-strong" : "text-muted")}
                >
                  <Icon aria-hidden className="size-[22px]" strokeWidth={active ? 2.4 : 2} />
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={open}
              className={cn("flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium", moreActive ? "text-accent-strong" : "text-muted")}
            >
              <MoreHorizontal aria-hidden className="size-[22px]" />
              More
            </button>
          </li>
        </ul>
      </nav>
      {open && <MoreSheet items={rest} showAdmin={showAdmin} onClose={() => setOpen(false)} />}
    </>
  );
}

function MoreSheet({ items, showAdmin, onClose }: { items: typeof primaryNav; showAdmin: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="More sections">
      <button aria-label="Close" className="absolute inset-0 bg-black/40" onClick={onClose} tabIndex={-1} />
      <div className="pb-safe absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-border bg-surface p-4 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">More</h2>
          <button ref={closeRef} onClick={onClose} className="grid size-11 place-items-center rounded-lg hover:bg-surface-2" aria-label="Close menu">
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[...items, { key: "settings", label: "Settings", href: "/app/settings/profile", icon: Settings, description: "Profile and preferences", milestone: "M1" },
            ...(showAdmin ? [{ key: "admin", label: "Admin", href: "/admin", icon: ShieldCheck, description: "Administration", milestone: "M1" }] : [])].map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.key}>
                <Link href={item.href} onClick={onClose} className="flex min-h-16 items-center gap-3 rounded-xl border border-border px-3 py-2 hover:bg-surface-2">
                  <Icon aria-hidden className="size-5 shrink-0 text-accent" />
                  <span className="text-sm font-medium">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
