"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { friendlyDbError, formString, NOT_CONFIGURED } from "@/lib/errors";
import { toPickupIso } from "@/lib/booking";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { guestBookingSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/action-state";

export interface GuestBookingConfirmation {
  booking_id: string;
  reference: string;
  status: string;
  booking_type: string;
  pickup_location: string;
  destination: string;
  pickup_at: string;
  passengers: number;
  vehicle_category_name: string;
}

const FIELD_KEYS = [
  "booking_type",
  "airport_id",
  "pickup_location_id",
  "destination_location_id",
  "date",
  "time",
  "flight_number",
  "passengers",
  "vehicle_category_id",
  "special_instructions",
  "contact_name",
  "contact_phone",
  "contact_email",
  "website",
] as const;

export async function createBooking(
  _prev: ActionState<GuestBookingConfirmation>,
  formData: FormData
): Promise<ActionState<GuestBookingConfirmation>> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_CONFIGURED };

  // Honeypot anti-spam check
  if (formString(formData, "website").trim() !== "") {
    return { ok: false, error: "Unable to submit your request. Please refresh and try again." };
  }

  const raw: Record<string, string> = {};
  for (const key of FIELD_KEYS) raw[key] = formString(formData, key);

  const parsed = guestBookingSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please check the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const v = parsed.data;

  // Rate limiting by client IP and phone number
  const ip = await getClientIp();
  const ipLimit = checkRateLimit(`book-ip:${ip}`, 8, 10 * 60_000);
  if (!ipLimit.allowed) {
    return {
      ok: false,
      error: `Too many booking attempts. Please wait ${ipLimit.retryAfterSec} seconds before trying again.`,
    };
  }

  const phoneDigits = v.contact_phone.replace(/[^0-9]/g, "").slice(-9);
  const phoneLimit = checkRateLimit(`book-phone:${phoneDigits}`, 5, 10 * 60_000);
  if (!phoneLimit.allowed) {
    return {
      ok: false,
      error: "Several requests were recently received for this phone number. Please wait a few minutes.",
    };
  }

  const pickupAt = toPickupIso(v.date, v.time);
  if (Number.isNaN(Date.parse(pickupAt))) {
    return {
      ok: false,
      error: "Please choose a valid travel date and time.",
      fieldErrors: { date: ["Choose a valid date"] },
    };
  }

  const supabase = await createClient();

  // Check configurable lead time on server as well (DB trigger also enforces authoritatively)
  const { data: leadRow } = await supabase.from("admin_settings").select("value").eq("key", "min_lead_hours").maybeSingle();
  const minLeadHours = Number(leadRow?.value ?? 2) || 2;
  if (Date.parse(pickupAt) < Date.now() + minLeadHours * 3_600_000) {
    return {
      ok: false,
      error: `Pickup time must be at least ${minLeadHours} hours from now.`,
      fieldErrors: { time: [`Choose a time at least ${minLeadHours} hours from now`] },
    };
  }

  const { data, error } = await supabase.rpc("create_guest_booking", {
    p_booking_type: v.booking_type,
    p_pickup_location_id: v.pickup_location_id ?? null,
    p_destination_location_id: v.destination_location_id ?? null,
    p_airport_id: v.airport_id ?? null,
    p_pickup_at: pickupAt,
    p_passengers: v.passengers,
    p_vehicle_category_id: v.vehicle_category_id,
    p_contact_name: v.contact_name,
    p_contact_phone: v.contact_phone,
    p_contact_email: v.contact_email ?? null,
    p_flight_number: v.flight_number ?? null,
    p_special_instructions: v.special_instructions ?? null,
  });

  if (error) {
    if (/create_guest_booking|PGRST202/i.test(error.message)) {
      return {
        ok: false,
        error: "The booking database update has not been applied yet. Please ask the administrator to run the latest Supabase migrations.",
      };
    }
    return { ok: false, error: friendlyDbError(error, "We could not submit your request. Please try again.") };
  }

  const row = (Array.isArray(data) ? data[0] : data) as GuestBookingConfirmation | undefined;
  if (!row) {
    return { ok: false, error: "We could not confirm submission. Please try again." };
  }

  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: `Request ${row.reference} submitted. Awaiting driver and vehicle assignment.`,
    data: row,
  };
}

export async function cancelBooking(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser("/account");
  const id = z.string().uuid().safeParse(formString(formData, "booking_id"));
  if (!id.success) return { ok: false, error: "Booking not found." };
  const reason = formString(formData, "reason").trim().slice(0, 500);

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_booking", { p_booking_id: id.data, p_reason: reason || null });
  if (error) return { ok: false, error: friendlyDbError(error, "We could not cancel this booking. Please try again.") };

  revalidatePath("/account", "layout");
  return { ok: true, message: "Your booking has been cancelled." };
}
