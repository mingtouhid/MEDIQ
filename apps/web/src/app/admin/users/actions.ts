"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type RoleActionState = { error?: string; ok?: string };

const roleSchema = z.object({
  userId: z.uuid("Invalid user id."),
  role: z.enum(["resident", "specialist", "faculty_editor", "organization_admin", "platform_admin"]),
  grant: z.enum(["true", "false"]),
});

export async function setUserRole(_: RoleActionState, form: FormData): Promise<RoleActionState> {
  const parsed = roleSchema.safeParse({
    userId: form.get("userId"),
    role: form.get("role"),
    grant: form.get("grant"),
  });
  if (!parsed.success) return { error: "Invalid role request." };

  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in" || viewer.aal !== "aal2") {
    return { error: "MFA verification (aal2) is required." };
  }
  if (!(await hasPermission("roles.manage"))) {
    return { error: "You do not have permission to manage roles." };
  }

  const grant = parsed.data.grant === "true";
  if (viewer.id === parsed.data.userId && parsed.data.role === "platform_admin" && !grant) {
    return { error: "You cannot remove your own platform administrator role." };
  }

  const supabase = await createClient();
  if (!supabase) return { error: "Database unavailable." };

  const { error } = await supabase.rpc("admin_set_role", {
    p_user: parsed.data.userId,
    p_role: parsed.data.role,
    p_grant: grant,
  });
  if (error) return { error: "Could not update role. Verify your MFA session and try again." };

  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return { ok: `${grant ? "Granted" : "Revoked"} ${parsed.data.role.replace("_", " ")}.` };
}
