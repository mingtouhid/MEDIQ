"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function AdminTabs({
  canAudit,
  canManageRoles,
  canManageAi,
  canEditContent,
  canRunEval,
}: {
  canAudit: boolean;
  canManageRoles: boolean;
  canManageAi: boolean;
  canEditContent: boolean;
  canRunEval?: boolean;
}) {
  const pathname = usePathname();
  const tabs = [
    { href: "/admin", label: "Audit log", visible: canAudit },
    { href: "/admin/content", label: "Knowledge topics", visible: canEditContent },
    { href: "/admin/pathways", label: "Clinical pathways", visible: canEditContent },
    { href: "/admin/drugs", label: "Drug monographs", visible: canEditContent },
    { href: "/admin/users", label: "Users & roles", visible: canManageRoles },
    { href: "/admin/requests", label: "Data requests", visible: canManageRoles },
    { href: "/admin/ai", label: "AI & safety", visible: canManageAi },
    { href: "/admin/eval", label: "Eval & pilot", visible: Boolean(canRunEval) },
  ].filter((t) => t.visible);

  return (
    <nav aria-label="Administration" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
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
