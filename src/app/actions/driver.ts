"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireDriver } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, formString } from "@/lib/errors";
import type { ActionState } from "@/lib/action-state";

const availabilitySchema = z.object({
  is_online: z.enum(["true", "false"]),
  vehicle_id: z.string().uuid().optional().or(z.literal("")),
});

export async function setDriverAvailability(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireDriver("/driver");
  const parsed = availabilitySchema.safeParse({
    is_online: formString(formData, "is_online"),
    vehicle_id: formString(formData, "vehicle_id"),
  });
  if (!parsed.success) return { ok: false, error: "Choose an availability status and verified vehicle." };
  if (parsed.data.is_online === "true" && !parsed.data.vehicle_id) {
    return { ok: false, error: "Select a verified vehicle before going online." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("driver_set_availability", {
    p_is_online: parsed.data.is_online === "true",
    p_available_from: null,
    p_available_until: null,
    p_vehicle_id: parsed.data.vehicle_id || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update your availability.") };

  revalidatePath("/driver");
  return { ok: true, message: parsed.data.is_online === "true" ? "You are online for trip offers." : "You are offline." };
}

const offerResponseSchema = z.object({
  offer_id: z.string().uuid(),
  decision: z.enum(["accept", "reject"]),
  reason: z.string().trim().max(500).optional(),
});

export async function respondToDriverOffer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireDriver("/driver");
  const parsed = offerResponseSchema.safeParse({
    offer_id: formString(formData, "offer_id"),
    decision: formString(formData, "decision"),
    reason: formString(formData, "reason"),
  });
  if (!parsed.success) return { ok: false, error: "This trip offer could not be processed." };

  const supabase = await createClient();
  if (parsed.data.decision === "accept") {
    const { data, error } = await supabase.rpc("driver_accept_booking_offer", { p_offer_id: parsed.data.offer_id });
    if (error) return { ok: false, error: friendlyDbError(error, "Could not accept this trip offer.") };
    if (data !== "accepted") {
      revalidatePath("/driver");
      revalidatePath("/admin", "layout");
      return { ok: false, error: "This offer expired or is no longer available. The next eligible driver will be contacted." };
    }
    revalidatePath("/driver");
    revalidatePath("/account", "layout");
    return { ok: true, message: "Trip accepted. The customer and admin have been notified." };
  }

  const { error } = await supabase.rpc("driver_reject_booking_offer", {
    p_offer_id: parsed.data.offer_id,
    p_reason: parsed.data.reason || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error, "Could not reject this trip offer.") };

  revalidatePath("/driver");
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Offer rejected. The next eligible driver will be contacted." };
}
