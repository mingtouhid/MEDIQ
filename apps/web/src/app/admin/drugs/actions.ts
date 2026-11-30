"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function reviewDrugMonographAction(formData: FormData): Promise<void> {
  const viewer = await getViewer();
  const supabase = await createClient();
  if (!supabase || !viewer || viewer.mode !== "signed-in") return;

  const drugId = z.string().uuid().safeParse(formData.get("drugId"));
  const status = z.enum(["draft", "approved", "published", "archived"]).safeParse(formData.get("status"));
  if (!drugId.success || !status.success) return;

  await supabase.rpc("editor_review_drug", { p_drug_id: drugId.data, p_to_status: status.data });
  revalidatePath("/admin/drugs");
  revalidatePath("/app/drugs");
}
