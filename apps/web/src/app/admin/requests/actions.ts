"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer, hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ResolveRequestState = { error?: string; ok?: string };

const resolveSchema = z.object({
  requestId: z.uuid("Invalid request id."),
  status: z.enum(["in_progress", "completed", "rejected"]),
  note: z.string().max(300).optional(),
});

export async function resolveDataRequest(_: ResolveRequestState, form: FormData): Promise<ResolveRequestState> {
  const parsed = resolveSchema.safeParse({
    requestId: form.get("requestId"),
    status: form.get("status"),
    note: form.get("note") || undefined,
  });
  if (!parsed.success) return { error: "Invalid request status update." };

  const viewer = await getViewer();
  if (!viewer || viewer.mode !== "signed-in" || viewer.aal !== "aal2") {
    return { error: "MFA verification (aal2) is required." };
  }
  if (!(await hasPermission("roles.manage"))) {
    return { error: "You do not have permission to process data requests." };
  }

  const supabase = await createClient();
  if (!supabase) return { error: "Database unavailable." };

  const { error } = await supabase.rpc("admin_resolve_data_request", {
    p_request_id: parsed.data.requestId,
    p_status: parsed.data.status,
    p_note: parsed.data.note ?? null,
  });
  if (error) return { error: "Could not update data request status." };

  revalidatePath("/admin/requests");
  revalidatePath("/admin");
  return { ok: `Marked ${parsed.data.status.replace("_", " ")}.` };
}
