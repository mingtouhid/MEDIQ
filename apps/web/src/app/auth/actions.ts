"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

const emailSchema = z.email("Enter a valid email address.");
const passwordSchema = z.string().min(10, "Use at least 10 characters.").max(128);

/** Only allow redirects to our own /app paths (prevents open redirects). */
function safeNext(raw: FormDataEntryValue | null) {
  const v = typeof raw === "string" ? raw : "";
  return v.startsWith("/app") || v === "/onboarding" ? v : "/app";
}

async function origin() {
  const h = await headers();
  return process.env.NEXT_PUBLIC_SITE_URL ?? `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

export async function signInWithPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(form.get("email"));
  const password = z.string().min(1, "Enter your password.").safeParse(form.get("password"));
  if (!email.success) return { error: email.error.issues[0].message };
  if (!password.success) return { error: password.error.issues[0].message };

  const supabase = await createClient();
  if (!supabase) return { error: "Sign-in is off in preview mode." };
  const { error } = await supabase.auth.signInWithPassword({ email: email.data, password: password.data });
  // Same message whether the email exists or not (no account enumeration).
  if (error) return { error: "Email or password is incorrect." };
  redirect(safeNext(form.get("next")));
}

export async function sendMagicLink(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { error: email.error.issues[0].message };
  const supabase = await createClient();
  if (!supabase) return { error: "Sign-in is off in preview mode." };
  const next = safeNext(form.get("next"));
  await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: false },
  });
  return { message: "If an account exists for that email, a sign-in link is on its way." };
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(form.get("email"));
  const password = passwordSchema.safeParse(form.get("password"));
  if (!email.success) return { error: email.error.issues[0].message };
  if (!password.success) return { error: password.error.issues[0].message };
  if (form.get("terms") !== "on") return { error: "Please confirm you have read the privacy notice." };

  const supabase = await createClient();
  if (!supabase) return { error: "Sign-up is off in preview mode." };
  const { error } = await supabase.auth.signUp({
    email: email.data,
    password: password.data,
    options: { emailRedirectTo: `${await origin()}/auth/callback?next=/onboarding` },
  });
  if (error) return { error: "We could not create the account. Try again, or sign in if you already have one." };
  return { message: "Check your email to confirm your address, then continue to onboarding." };
}
