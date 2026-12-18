"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { NOT_CONFIGURED, formString } from "@/lib/errors";
import { safeNext } from "@/lib/booking";
import { forgotSchema, loginSchema, newPasswordSchema, registerSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/action-state";

async function siteOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_CONFIGURED };
  const parsed = loginSchema.safeParse({ email: formString(formData, "email"), password: formString(formData, "password") });
  if (!parsed.success) return { ok: false, error: "Please check your details.", fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    const unconfirmed = /not confirmed/i.test(error.message);
    return { ok: false, error: unconfirmed ? "Please confirm your email address first. Check your inbox." : "Incorrect email or password." };
  }
  redirect(safeNext(formString(formData, "next")));
}

export async function register(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_CONFIGURED };
  const parsed = registerSchema.safeParse({
    full_name: formString(formData, "full_name"),
    phone: formString(formData, "phone"),
    email: formString(formData, "email"),
    password: formString(formData, "password"),
    confirm_password: formString(formData, "confirm_password"),
  });
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const next = safeNext(formString(formData, "next"));
  const origin = await siteOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name, phone: parsed.data.phone },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    console.error("[auth] signUp failed:", error.message);
    return { ok: false, error: "We could not create your account. If you already have one, log in or reset your password." };
  }
  if (data.session) redirect(next); // Email confirmation disabled: signed in immediately.
  return { ok: true, message: "Account created. Check your email and click the confirmation link to finish signing up." };
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_CONFIGURED };
  const parsed = forgotSchema.safeParse({ email: formString(formData, "email") });
  if (!parsed.success) return { ok: false, error: "Please check your details.", fieldErrors: parsed.error.flatten().fieldErrors };

  const origin = await siteOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
  });
  if (error) console.error("[auth] reset request failed:", error.message);
  // Same answer whether or not the email exists, to avoid revealing registered addresses.
  return { ok: true, message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_CONFIGURED };
  const parsed = newPasswordSchema.safeParse({
    password: formString(formData, "password"),
    confirm_password: formString(formData, "confirm_password"),
  });
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Your session has expired. Request a new reset link." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    console.error("[auth] updateUser failed:", error.message);
    return { ok: false, error: "We could not update your password. Try a different one." };
  }
  if (formString(formData, "redirect") === "1") redirect("/account?password=updated");
  revalidatePath("/account/profile");
  return { ok: true, message: "Your password has been updated." };
}
