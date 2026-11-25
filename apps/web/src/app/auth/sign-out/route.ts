import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase?.auth.signOut();
  const res = NextResponse.redirect(new URL("/auth/sign-in", request.url), { status: 303 });
  // Ask the browser to drop cached data for this origin (cache storage + storage), not cookies set by others.
  res.headers.set("Clear-Site-Data", '"cache", "storage"');
  return res;
}
