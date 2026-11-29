import type { NextRequest } from "next/server";
import { handleCaseWorkflowPost } from "@/lib/clinical/api-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleCaseWorkflowPost(request, id, "case_differential");
}
