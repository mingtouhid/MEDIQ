"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const tabs = [
  { href: "/app/tools", label: "All tools & history", exact: true },
  { href: "/app/tools/mse", label: "Digital MSE", exact: false },
  { href: "/app/tools/safety-plan", label: "Suicide safety plan", exact: false },
  { href: "/app/tools/calculators", label: "Medical calculators", exact: false },
  { href: "/app/tools/scales/ciwa-ar", label: "Rating scales", exact: false, matchPrefix: "/app/tools/scales" },
];

export function ToolTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Psychiatry tools" className="mb-6 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-border">
        {tabs.map((t) => {
          const active = t.matchPrefix
            ? pathname.startsWith(t.matchPrefix)
            : t.exact
              ? pathname === t.href
              : pathname.startsWith(t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px flex min-h-11 items-center border-b-2 px-4 text-sm font-medium transition-colors",
                  active ? "border-accent text-accent-strong" : "border-transparent text-muted hover:text-text",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
