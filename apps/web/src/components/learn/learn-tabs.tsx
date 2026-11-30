"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const tabs = [
  { href: "/app/learn", label: "Overview & analytics", exact: true },
  { href: "/app/learn/mcq", label: "MCQs & vignettes", exact: false },
  { href: "/app/learn/viva", label: "Viva & OSCE simulator", exact: false },
  { href: "/app/learn/revision", label: "Spaced repetition", exact: false },
  { href: "/app/learn/notebook", label: "Incorrect notebook", exact: false },
];

export function LearnTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Postgraduate learning" className="mb-6 -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-border">
        {tabs.map((t) => {
          const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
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
