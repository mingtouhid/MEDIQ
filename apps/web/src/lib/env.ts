import { z } from "zod";

/**
 * Public (browser-safe) environment. Only the Supabase URL and the
 * *publishable* key may ever appear here. The service-role/secret key is
 * deliberately absent from this schema and from the whole web app (ADR-004).
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url().optional(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20).optional(),
  NEXT_PUBLIC_SITE_URL: z.url().optional(),
});

export type PublicEnv = z.infer<typeof publicSchema>;

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL || undefined,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: source.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
    NEXT_PUBLIC_SITE_URL: source.NEXT_PUBLIC_SITE_URL || undefined,
  });
  if (!parsed.success) {
    throw new Error(`Invalid public environment: ${z.prettifyError(parsed.error)}`);
  }
  const key = parsed.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (key && /^sb_secret_|service_role/i.test(key)) {
    throw new Error("A secret Supabase key was put in a NEXT_PUBLIC_ variable. Use the publishable key.");
  }
  return parsed.data;
}

/**
 * Defaults for the MEDIQ Supabase project (Mumbai). Both values are PUBLIC by
 * design: the URL is the API address and the publishable key only identifies
 * the project; Row Level Security is what protects data (ADR-014). Hosting
 * environment variables, when set, override these. Set
 * NEXT_PUBLIC_MEDIQ_PREVIEW=1 to force preview mode (no backend).
 */
export const DEFAULT_SUPABASE_URL = "https://ijsraylifekvnfygtntn.supabase.co";
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_K8v_ghh4mUsSh18HoHr4jA_72TPGk5Y";

const forcePreview = process.env.NEXT_PUBLIC_MEDIQ_PREVIEW === "1";

// Next.js inlines NEXT_PUBLIC_* only when referenced literally.
export const publicEnv = parsePublicEnv({
  NEXT_PUBLIC_SUPABASE_URL: forcePreview ? undefined : process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: forcePreview
    ? undefined
    : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL:
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined),
});

/** True when the app has a Supabase project to talk to. Without one it runs in preview mode with no data. */
export const isSupabaseConfigured = Boolean(
  publicEnv.NEXT_PUBLIC_SUPABASE_URL && publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
