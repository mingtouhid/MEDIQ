import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export type RoleKey = "resident" | "specialist" | "faculty_editor" | "organization_admin" | "platform_admin";

/** Roles whose permissions only count in an MFA (aal2) session; mirrors public.roles.requires_mfa. */
export const PRIVILEGED_ROLES: RoleKey[] = ["faculty_editor", "organization_admin", "platform_admin"];

export type Viewer =
  | { mode: "preview" }
  | {
      mode: "signed-in";
      id: string;
      email: string | null;
      displayName: string;
      roles: RoleKey[];
      onboarded: boolean;
      aal: "aal1" | "aal2";
    };

/**
 * Data Access Layer entry point: the one place that reads the session.
 * Returns a narrow viewer object; never the raw session or tokens.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  if (!isSupabaseConfigured) return { mode: "preview" };
  const supabase = await createClient();
  if (!supabase) return { mode: "preview" };

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const [{ data: profile }, { data: roleRows }] = await Promise.all([
    supabase.from("profiles").select("display_name, onboarded_at").eq("id", claims.sub).maybeSingle(),
    supabase.from("user_roles").select("role_key").eq("user_id", claims.sub),
  ]);

  return {
    mode: "signed-in",
    id: claims.sub,
    email: (claims.email as string | undefined) ?? null,
    displayName: profile?.display_name || (claims.email as string | undefined)?.split("@")[0] || "Clinician",
    roles: (roleRows ?? []).map((r) => r.role_key as RoleKey),
    onboarded: Boolean(profile?.onboarded_at),
    aal: (claims.aal as "aal1" | "aal2") ?? "aal1",
  };
});

/** For pages under /app: signed-in and onboarded (or preview mode). */
export async function requireViewer() {
  const viewer = await getViewer();
  if (!viewer) redirect("/auth/sign-in");
  if (viewer.mode === "signed-in" && !viewer.onboarded) redirect("/onboarding");
  return viewer;
}

/** Does the signed-in user have a verified authenticator? */
export const hasVerifiedFactor = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  if (!supabase) return false;
  const { data } = await supabase.auth.mfa.listFactors();
  return (data?.totp ?? []).length > 0;
});

/** Server-side permission check backed by the database function private.has_permission. */
export const hasPermission = cache(async (permission: string): Promise<boolean> => {
  const supabase = await createClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("has_permission", { perm: permission });
  return !error && data === true;
});
