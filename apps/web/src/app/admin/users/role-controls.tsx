"use client";

import { useActionState } from "react";
import { setUserRole, type RoleActionState } from "./actions";

const ALL_ROLES = [
  { key: "resident", label: "Resident" },
  { key: "specialist", label: "Specialist" },
  { key: "faculty_editor", label: "Faculty editor" },
  { key: "organization_admin", label: "Org admin" },
  { key: "platform_admin", label: "Platform admin" },
] as const;

export function RoleToggleRow({
  userId,
  assignedRoles,
  isSelf,
}: {
  userId: string;
  assignedRoles: string[];
  isSelf: boolean;
}) {
  const [state, action, pending] = useActionState<RoleActionState, FormData>(setUserRole, {});

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {ALL_ROLES.map((r) => {
          const active = assignedRoles.includes(r.key);
          const locked = isSelf && r.key === "platform_admin" && active;
          return (
            <form key={r.key} action={action}>
              <input type="hidden" name="userId" value={userId} />
              <input type="hidden" name="role" value={r.key} />
              <input type="hidden" name="grant" value={active ? "false" : "true"} />
              <button
                type="submit"
                disabled={pending || locked}
                title={locked ? "Cannot revoke your own platform admin role" : active ? `Revoke ${r.label}` : `Grant ${r.label}`}
                className={`min-h-9 rounded-full border px-3 text-xs font-medium transition-colors disabled:opacity-50 ${
                  active
                    ? "border-accent bg-accent-soft text-accent-strong hover:opacity-85"
                    : "border-border text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                {active ? `✓ ${r.label}` : `+ ${r.label}`}
              </button>
            </form>
          );
        })}
      </div>
      {state.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-xs text-accent-strong">{state.ok}</p>}
    </div>
  );
}
