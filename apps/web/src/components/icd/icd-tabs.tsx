"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const tabs = [
  { href: "/app/icd", label: "Search & browse" },
  { href: "/app/icd/coding-tool", label: "Embedded Coding Tool" },
  { href: "/app/icd/sessions", label: "Coding sessions" },
];

export function IcdTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="ICD-11 tools" className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-border">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px flex min-h-11 items-center border-b-2 px-4 text-sm font-medium",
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
