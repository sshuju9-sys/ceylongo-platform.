"use server";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { friendlyDbError, formString, NOT_CONFIGURED } from "@/lib/errors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { trackBookingSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/action-state";
import type { TrackBookingResult } from "@/lib/types";

export async function trackBookingAction(
  _prev: ActionState<TrackBookingResult>,
  formData: FormData
): Promise<ActionState<TrackBookingResult>> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_CONFIGURED };

  if (formString(formData, "website").trim() !== "") {
    return { ok: false, error: "Unable to verify request." };
  }

  const parsed = trackBookingSchema.safeParse({
    reference: formString(formData, "reference"),
    phone: formString(formData, "phone"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please enter both your booking reference and phone number.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const ip = await getClientIp();
  const limit = checkRateLimit(`track-ip:${ip}`, 20, 5 * 60_000);
  if (!limit.allowed) {
    return {
      ok: false,
      error: `Too many tracking attempts. Please wait ${limit.retryAfterSec} seconds and try again.`,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("track_booking", {
    p_reference: parsed.data.reference,
    p_phone: parsed.data.phone,
  });

  if (error) {
    return { ok: false, error: friendlyDbError(error, "Could not look up booking status right now.") };
  }

  const row = (Array.isArray(data) ? data[0] : data) as TrackBookingResult | undefined;
  if (!row) {
    return {
      ok: false,
      error: "No booking matched that reference and phone number. Check both and try again.",
    };
  }

  return { ok: true, data: row };
}
