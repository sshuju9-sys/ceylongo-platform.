import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import type { AppUser, Profile } from "@/lib/types";

/** Current signed-in user (verified with Supabase) plus profile, or null. */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, phone, role, status, created_at")
    .eq("id", user.id)
    .maybeSingle();
  return { id: user.id, email: user.email ?? "", profile: (profile as Profile | null) ?? null };
});

export async function requireUser(nextPath = "/account"): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

/** Admin pages: signed in AND an active admin profile. Re-checked on every request. */
export async function requireAdmin(nextPath = "/admin"): Promise<AppUser> {
  const user = await requireUser(nextPath);
  if (user.profile?.role !== "admin" || user.profile.status !== "active") redirect("/account");
  return user;
}

/** Driver portal pages require an active driver profile. */
export async function requireDriver(nextPath = "/driver"): Promise<AppUser> {
  const user = await requireUser(nextPath);
  if (user.profile?.role !== "driver" || user.profile.status !== "active") {
    redirect(user.profile?.role === "admin" && user.profile.status === "active" ? "/admin" : "/account");
  }
  return user;
}

export function headerUser(user: AppUser | null) {
  if (!user) return null;
  return {
    name: user.profile?.full_name || user.email,
    isAdmin: user.profile?.role === "admin" && user.profile.status === "active",
  };
}
