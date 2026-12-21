"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { friendlyDbError, formString, NOT_CONFIGURED } from "@/lib/errors";
import { toPickupIso } from "@/lib/booking";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getBookingRouteDistanceMeters } from "@/lib/fare-server";
import { calculateFare } from "@/lib/fare";
import { fareQuoteMatchesBooking, verifyFareQuoteToken } from "@/lib/fare-quote-token";
import { extractGuestBookingInput } from "@/lib/guest-booking-input";
import type { FareSnapshot } from "@/lib/fare";
import type { FareRouteInput } from "@/lib/fare-server";
import { guestBookingSchema } from "@/lib/validation";
import type { ActionState } from "@/lib/action-state";
import type { BookingStatus } from "@/lib/types";

export interface GuestBookingConfirmation {
  booking_id: string;
  reference: string;
  status: BookingStatus;
  booking_type: string;
  pickup_location: string;
  destination: string;
  pickup_at: string;
  passengers: number;
  vehicle_category_name: string;
  estimated_fare: number | null;
  distance_meters: number | null;
  fare_breakdown: FareSnapshot;
  fare_quote_status: "automatically_calculated" | "manual_quote_required" | "manual_quote_provided";
}

export async function createBooking(
  _prev: ActionState<GuestBookingConfirmation>,
  formData: FormData
): Promise<ActionState<GuestBookingConfirmation>> {
  if (!isSupabaseConfigured()) return { ok: false, error: NOT_CONFIGURED };
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, error: "Secure server-side fare validation is not configured. Please contact CeylonGo." };
  }

  // Honeypot anti-spam check
  if (formString(formData, "website").trim() !== "") {
    return { ok: false, error: "Unable to submit your request. Please refresh and try again." };
  }

  const raw = extractGuestBookingInput(formData);
  const parsed = guestBookingSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please check the highlighted fields.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const v = parsed.data;
  if (formString(formData, "fare_confirmed") !== "true") {
    return { ok: false, error: "Review and confirm the journey details and fare before submitting." };
  }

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
  const user = await getCurrentUser();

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

  const serverClient = createAdminClient();
  const route: FareRouteInput = {
    booking_type: v.booking_type,
    pickup_location_id: v.pickup_location_id ?? null,
    destination_location_id: v.destination_location_id ?? null,
    airport_id: v.airport_id ?? null,
  };
  const distanceMeters = await getBookingRouteDistanceMeters(supabase, route);
  const quoteToken = formString(formData, "fare_quote_token").trim();
  let confirmedFare: number | null = null;

  if (distanceMeters !== null) {
    const { data: fareSetting, error: fareSettingError } = await serverClient
      .from("vehicle_category_fares")
      .select("base_fare, price_per_km, minimum_fare, additional_charges")
      .eq("vehicle_category_id", v.vehicle_category_id)
      .eq("is_enabled", true)
      .maybeSingle();
    if (fareSettingError) {
      console.error("[booking:fare-confirmation]", fareSettingError.message);
      return { ok: false, error: "Could not verify the current fare. Please try again." };
    }

    if (fareSetting) {
      const signedQuote = quoteToken ? verifyFareQuoteToken(quoteToken) : null;
      if (
        !signedQuote
        || !fareQuoteMatchesBooking(signedQuote, route, v.vehicle_category_id, distanceMeters)
      ) {
        return {
          ok: false,
          error: "The fare estimate is missing or out of date. Review the current estimate and confirm again.",
        };
      }

      const currentFare = calculateFare(distanceMeters, {
        base_fare: Number(fareSetting.base_fare),
        price_per_km: Number(fareSetting.price_per_km),
        minimum_fare: Number(fareSetting.minimum_fare),
        additional_charges: Number(fareSetting.additional_charges),
      });
      if (signedQuote.final_fare !== currentFare.finalFare) {
        return {
          ok: false,
          error: "The fare has changed. Review the current estimate and confirm again.",
        };
      }
      confirmedFare = currentFare.finalFare;
    } else if (quoteToken) {
      return {
        ok: false,
        error: "Automatic pricing is no longer available. Review the manual quotation notice before submitting.",
      };
    }
  } else if (quoteToken) {
    return {
      ok: false,
      error: "The route estimate is no longer available. Review the latest fare information before submitting.",
    };
  }

  const { data, error } = await serverClient.rpc("create_guest_booking_with_confirmed_fare", {
    p_customer_id: user?.id ?? null,
    p_route_distance_meters: distanceMeters,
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
    p_confirmed_fare: confirmedFare,
  });

  if (error) {
    if (/create_guest_booking_with_confirmed_fare|PGRST202/i.test(error.message)) {
      return {
        ok: false,
        error: "The booking and dispatch database update has not been applied yet. Please ask the administrator to run the latest Supabase migrations.",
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
