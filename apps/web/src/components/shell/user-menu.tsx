"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { LogOut, Moon, Sun, Monitor, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import { clearPrivateCaches } from "@/components/pwa/cache";

export function UserMenu({ name, email, preview }: { name: string; email: string | null; preview: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { theme, setTheme } = useTheme();
  // True only after hydration, so the theme radio never mismatches the server HTML.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const initials = name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={initials ? `${initials} account menu` : "Account menu"}
        className="grid size-11 place-items-center rounded-full"
      >
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong">{initials || <UserRound className="size-4" />}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-72 rounded-xl border border-border bg-surface p-2 shadow-xl">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className="truncate text-xs text-muted">{preview ? "Preview mode: no account connected" : email}</p>
          </div>
          <div className="my-1 border-t border-border" />
          <p className="px-3 pt-1 pb-1.5 text-xs font-medium text-muted">Theme</p>
          <div className="grid grid-cols-3 gap-1 px-2 pb-2">
            {([["light", Sun, "Light"], ["dark", Moon, "Dark"], ["system", Monitor, "System"]] as const).map(([value, Icon, label]) => (
              <button
                key={value}
                role="menuitemradio"
                aria-checked={mounted && theme === value}
                onClick={() => setTheme(value)}
                className={cn("flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg text-xs", mounted && theme === value ? "bg-accent-soft text-accent-strong" : "hover:bg-surface-2")}
              >
                <Icon aria-hidden className="size-4" />{label}
              </button>
            ))}
          </div>
          <div className="my-1 border-t border-border" />
          <Link role="menuitem" href="/app/settings/profile" className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm hover:bg-surface-2" onClick={() => setOpen(false)}>
            <UserRound aria-hidden className="size-4" /> Profile and settings
          </Link>
          {!preview && (
            <form action="/auth/sign-out" method="post" onSubmit={() => { void clearPrivateCaches(); }}>
              <button role="menuitem" type="submit" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm hover:bg-surface-2">
                <LogOut aria-hidden className="size-4" /> Sign out
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
