"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError, formString } from "@/lib/errors";
import {
  airportAdminSchema,
  driverAdminSchema,
  locationAdminSchema,
  vehicleAdminSchema,
  vehicleCategoryAdminSchema,
} from "@/lib/validation";
import type { ActionState } from "@/lib/action-state";

const bookingStatusSchema = z.object({
  booking_id: z.string().uuid(),
  status: z.enum([
    "pending_assignment",
    "awaiting_driver",
    "driver_assigned",
    "driver_confirmed",
    "in_progress",
    "completed",
    "cancelled",
    "rejected",
  ]),
  note: z.string().trim().max(500).optional(),
});

export async function setBookingStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/bookings");
  const parsed = bookingStatusSchema.safeParse({
    booking_id: formString(formData, "booking_id"),
    status: formString(formData, "status"),
    note: formString(formData, "note"),
  });
  if (!parsed.success) return { ok: false, error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_booking_status", {
    p_booking_id: parsed.data.booking_id,
    p_status: parsed.data.status,
    p_note: parsed.data.note || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update the booking.") };

  revalidatePath("/admin", "layout");
  return { ok: true, message: "Booking status updated." };
}

const assignBookingSchema = z.object({
  booking_id: z.string().uuid(),
  driver_id: z.string().uuid("Select a verified driver"),
  vehicle_id: z.string().uuid("Select a verified vehicle"),
  note: z.string().trim().max(500).optional(),
});

export async function assignBooking(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/bookings");
  const parsed = assignBookingSchema.safeParse({
    booking_id: formString(formData, "booking_id"),
    driver_id: formString(formData, "driver_id"),
    vehicle_id: formString(formData, "vehicle_id"),
    note: formString(formData, "note"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Select both a verified driver and a verified vehicle.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { data: expirySetting, error: expiryError } = await supabase
    .from("admin_settings")
    .select("value")
    .eq("key", "driver_offer_expiry_seconds")
    .maybeSingle();
  if (expiryError) return { ok: false, error: friendlyDbError(expiryError, "Could not load driver offer settings.") };
  const expirySeconds = Number(expirySetting?.value ?? 120);
  if (!Number.isInteger(expirySeconds) || expirySeconds < 15 || expirySeconds > 3600) {
    return { ok: false, error: "Driver offer expiry must be configured between 15 and 3600 seconds." };
  }

  const { error } = await supabase.rpc("admin_create_driver_offer", {
    p_booking_id: parsed.data.booking_id,
    p_driver_id: parsed.data.driver_id,
    p_vehicle_id: parsed.data.vehicle_id,
    p_expires_at: new Date(Date.now() + expirySeconds * 1000).toISOString(),
    p_note: parsed.data.note || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error, "Could not offer this booking to the selected driver.") };

  revalidatePath("/admin", "layout");
  revalidatePath("/driver");
  return { ok: true, message: "Offer sent. The booking will be confirmed only after the driver accepts." };
}

const userStatusSchema = z.object({ user_id: z.string().uuid(), status: z.enum(["active", "suspended"]) });

export async function setCustomerStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/customers");
  const parsed = userStatusSchema.safeParse({ user_id: formString(formData, "user_id"), status: formString(formData, "status") });
  if (!parsed.success) return { ok: false, error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_status", { p_user_id: parsed.data.user_id, p_status: parsed.data.status });
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update the customer.") };

  revalidatePath("/admin/customers");
  return { ok: true, message: "Customer updated." };
}

export async function saveLocation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/locations");
  const idRaw = formString(formData, "id").trim();
  const parsed = locationAdminSchema.safeParse({
    id: idRaw || undefined,
    slug: formString(formData, "slug"),
    name_en: formString(formData, "name_en"),
    name_ta: formString(formData, "name_ta"),
    alt_names_text: formString(formData, "alt_names_text"),
    district: formString(formData, "district"),
    ds_division: formString(formData, "ds_division"),
    corridor_role: formString(formData, "corridor_role"),
    place_type: formString(formData, "place_type"),
    latitude: formString(formData, "latitude"),
    longitude: formString(formData, "longitude"),
    provider: formString(formData, "provider") || "admin_manual",
    provider_place_id: formString(formData, "provider_place_id").trim() || null,
    is_active: formString(formData, "is_active") !== "false",
  });

  if (!parsed.success) {
    return { ok: false, error: "Please fix the location fields.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const v = parsed.data;
  const altNames = v.alt_names_text
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const payload = {
    slug: v.slug,
    name_en: v.name_en,
    name_ta: v.name_ta,
    alt_names: altNames,
    district: v.district,
    ds_division: v.ds_division,
    corridor_role: v.corridor_role,
    place_type: v.place_type,
    latitude: v.latitude,
    longitude: v.longitude,
    provider: v.provider,
    provider_place_id: v.provider_place_id ?? null,
    is_active: v.is_active,
  };

  const supabase = await createClient();
  const { error } = v.id
    ? await supabase.from("service_locations").update(payload).eq("id", v.id)
    : await supabase.from("service_locations").insert(payload);

  if (error) return { ok: false, error: friendlyDbError(error, "Could not save location. Check for duplicate slug.") };

  revalidatePath("/admin/locations");
  revalidatePath("/book");
  return { ok: true, message: v.id ? "Location updated." : "Location added to service corridor." };
}

export async function toggleLocationStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/locations");
  const id = z.string().uuid().safeParse(formString(formData, "id"));
  const nextActive = formString(formData, "is_active") === "true";
  if (!id.success) return { ok: false, error: "Invalid location ID." };

  const supabase = await createClient();
  const { error } = await supabase.from("service_locations").update({ is_active: nextActive }).eq("id", id.data);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update location status.") };

  revalidatePath("/admin/locations");
  revalidatePath("/book");
  return { ok: true, message: nextActive ? "Location activated." : "Location deactivated." };
}

export async function saveAirport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/fleet");
  const idRaw = formString(formData, "id").trim();
  const parsed = airportAdminSchema.safeParse({
    id: idRaw || undefined,
    code: formString(formData, "code"),
    name_en: formString(formData, "name_en"),
    name_ta: formString(formData, "name_ta"),
    city: formString(formData, "city"),
    latitude: formString(formData, "latitude"),
    longitude: formString(formData, "longitude"),
    is_active: formString(formData, "is_active") !== "false",
    is_default: formString(formData, "is_default") === "true",
  });
  if (!parsed.success) return { ok: false, error: "Please check airport details.", fieldErrors: parsed.error.flatten().fieldErrors };

  const v = parsed.data;
  const supabase = await createClient();
  if (v.is_default) {
    await supabase.from("airports").update({ is_default: false }).eq("is_default", true);
  }
  const payload = {
    code: v.code,
    name_en: v.name_en,
    name_ta: v.name_ta,
    city: v.city,
    latitude: v.latitude,
    longitude: v.longitude,
    is_active: v.is_active,
    is_default: v.is_default,
  };
  const { error } = v.id ? await supabase.from("airports").update(payload).eq("id", v.id) : await supabase.from("airports").insert(payload);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not save airport.") };

  revalidatePath("/admin/fleet");
  revalidatePath("/book");
  return { ok: true, message: "Airport saved." };
}

export async function toggleAirportActive(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/fleet");
  const id = z.string().uuid().safeParse(formString(formData, "id"));
  const nextActive = formString(formData, "is_active") === "true";
  if (!id.success) return { ok: false, error: "Invalid airport." };

  const supabase = await createClient();
  const { error } = await supabase.from("airports").update({ is_active: nextActive }).eq("id", id.data);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update airport.") };

  revalidatePath("/admin/fleet");
  revalidatePath("/book");
  return { ok: true, message: nextActive ? "Airport activated." : "Airport deactivated." };
}

export async function saveVehicleCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/fleet");
  const idRaw = formString(formData, "id").trim();
  const parsed = vehicleCategoryAdminSchema.safeParse({
    id: idRaw || undefined,
    slug: formString(formData, "slug"),
    name: formString(formData, "name"),
    description: formString(formData, "description"),
    max_passengers: formString(formData, "max_passengers"),
    luggage_capacity: formString(formData, "luggage_capacity"),
    sort_order: formString(formData, "sort_order") || "10",
    is_active: formString(formData, "is_active") !== "false",
  });
  if (!parsed.success) return { ok: false, error: "Please check vehicle category fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const v = parsed.data;
  const payload = {
    slug: v.slug,
    name: v.name,
    description: v.description,
    max_passengers: v.max_passengers,
    luggage_capacity: v.luggage_capacity,
    sort_order: v.sort_order,
    is_active: v.is_active,
  };
  const supabase = await createClient();
  const { error } = v.id
    ? await supabase.from("vehicle_categories").update(payload).eq("id", v.id)
    : await supabase.from("vehicle_categories").insert(payload);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not save vehicle category.") };

  revalidatePath("/admin/fleet");
  revalidatePath("/book");
  return { ok: true, message: "Vehicle category saved." };
}

const fareAmount = z
  .string()
  .trim()
  .regex(/^\d{1,10}(?:\.\d{1,2})?$/, "Enter a non-negative amount with up to two decimals.")
  .transform(Number)
  .refine((value) => Number.isFinite(value) && value <= 9_999_999_999.99, "Amount is too high.");

const fareSettingSchema = z.object({
  vehicle_category_id: z.string().uuid(),
  base_fare: fareAmount,
  price_per_km: fareAmount,
  minimum_fare: fareAmount,
  additional_charges: fareAmount,
  is_enabled: z.boolean(),
});

export async function saveFareSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const admin = await requireAdmin("/admin/fares");
  const parsed = fareSettingSchema.safeParse({
    vehicle_category_id: formString(formData, "vehicle_category_id"),
    base_fare: formString(formData, "base_fare"),
    price_per_km: formString(formData, "price_per_km"),
    minimum_fare: formString(formData, "minimum_fare"),
    additional_charges: formString(formData, "additional_charges"),
    is_enabled: formString(formData, "is_enabled") === "true",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please enter valid non-negative fare amounts.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_category_fares").upsert(
    { ...parsed.data, updated_by: admin.id },
    { onConflict: "vehicle_category_id" },
  );
  if (error) return { ok: false, error: friendlyDbError(error, "Could not save fare settings.") };

  revalidatePath("/admin/fares");
  revalidatePath("/book");
  return { ok: true, message: "Fare settings saved." };
}

const manualBookingQuoteSchema = z.object({
  booking_id: z.string().uuid(),
  estimated_fare: fareAmount,
});

export async function setManualBookingQuote(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/bookings");
  const parsed = manualBookingQuoteSchema.safeParse({
    booking_id: formString(formData, "booking_id"),
    estimated_fare: formString(formData, "estimated_fare"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Enter a valid manual fare in LKR.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_manual_booking_quote", {
    p_booking_id: parsed.data.booking_id,
    p_estimated_fare: parsed.data.estimated_fare,
  });
  if (error) return { ok: false, error: friendlyDbError(error, "Could not save the manual quotation.") };

  revalidatePath("/admin/bookings");
  revalidatePath(`/admin/bookings/${parsed.data.booking_id}`);
  revalidatePath(`/account/bookings/${parsed.data.booking_id}`);
  return { ok: true, message: "Manual quotation saved." };
}

export async function saveDriver(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/fleet");
  const idRaw = formString(formData, "id").trim();
  const parsed = driverAdminSchema.safeParse({
    id: idRaw || undefined,
    full_name: formString(formData, "full_name"),
    phone: formString(formData, "phone"),
    license_number: formString(formData, "license_number"),
    home_area: formString(formData, "home_area"),
    is_verified: formString(formData, "is_verified") === "true",
    is_active: formString(formData, "is_active") !== "false",
    notes: formString(formData, "notes").trim() || null,
  });
  if (!parsed.success) return { ok: false, error: "Please check driver fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const v = parsed.data;
  const payload = {
    full_name: v.full_name,
    phone: v.phone,
    license_number: v.license_number,
    home_area: v.home_area,
    is_verified: v.is_verified,
    is_active: v.is_active,
    notes: v.notes ?? null,
  };
  const supabase = await createClient();
  const { error } = v.id ? await supabase.from("drivers").update(payload).eq("id", v.id) : await supabase.from("drivers").insert(payload);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not save driver.") };

  revalidatePath("/admin/fleet");
  revalidatePath("/admin/bookings");
  return { ok: true, message: "Driver saved." };
}

export async function toggleDriverFlags(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/fleet");
  const id = z.string().uuid().safeParse(formString(formData, "id"));
  const field = formString(formData, "field");
  const val = formString(formData, "value") === "true";
  if (!id.success || (field !== "is_verified" && field !== "is_active")) return { ok: false, error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.from("drivers").update({ [field]: val }).eq("id", id.data);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update driver.") };

  revalidatePath("/admin/fleet");
  revalidatePath("/admin/bookings");
  return { ok: true, message: "Driver updated." };
}

export async function saveVehicle(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/fleet");
  const idRaw = formString(formData, "id").trim();
  const parsed = vehicleAdminSchema.safeParse({
    id: idRaw || undefined,
    vehicle_category_id: formString(formData, "vehicle_category_id"),
    registration_number: formString(formData, "registration_number"),
    make_model: formString(formData, "make_model"),
    seat_capacity: formString(formData, "seat_capacity"),
    assigned_driver_id: formString(formData, "assigned_driver_id"),
    is_verified: formString(formData, "is_verified") === "true",
    is_active: formString(formData, "is_active") !== "false",
  });
  if (!parsed.success) return { ok: false, error: "Please check vehicle fields.", fieldErrors: parsed.error.flatten().fieldErrors };

  const v = parsed.data;
  const payload = {
    vehicle_category_id: v.vehicle_category_id,
    registration_number: v.registration_number,
    make_model: v.make_model,
    seat_capacity: v.seat_capacity,
    assigned_driver_id: v.assigned_driver_id ?? null,
    is_verified: v.is_verified,
    is_active: v.is_active,
  };
  const supabase = await createClient();
  const { error } = v.id ? await supabase.from("vehicles").update(payload).eq("id", v.id) : await supabase.from("vehicles").insert(payload);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not save vehicle. Check registration number.") };

  revalidatePath("/admin/fleet");
  revalidatePath("/book");
  return { ok: true, message: "Vehicle saved." };
}

export async function toggleVehicleFlags(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/fleet");
  const id = z.string().uuid().safeParse(formString(formData, "id"));
  const field = formString(formData, "field");
  const val = formString(formData, "value") === "true";
  if (!id.success || (field !== "is_verified" && field !== "is_active")) return { ok: false, error: "Invalid request." };

  const supabase = await createClient();
  const { error } = await supabase.from("vehicles").update({ [field]: val }).eq("id", id.data);
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update vehicle.") };

  revalidatePath("/admin/fleet");
  revalidatePath("/book");
  return { ok: true, message: "Vehicle updated." };
}
