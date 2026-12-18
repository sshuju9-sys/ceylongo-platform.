"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, formString } from "@/lib/errors";
import { profileSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/action-state";

export async function updateProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser("/account/profile");
  const parsed = profileSchema.safeParse({ full_name: formString(formData, "full_name"), phone: formString(formData, "phone") });
  if (!parsed.success) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
  if (error) return { ok: false, error: friendlyDbError(error, "We could not save your profile. Please try again.") };

  revalidatePath("/account", "layout");
  return { ok: true, message: "Profile saved." };
}

export async function markNotificationsRead(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const user = await requireUser("/account");
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update notifications.") };
  revalidatePath("/account");
  return { ok: true };
}
