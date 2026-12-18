import type { Metadata } from "next";
import { AppShell } from "@/components/site/AppShell";
import { BookingForm, type BookingDefaults } from "@/components/forms/BookingForm";
import { Alert } from "@/components/ui/Alert";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { colomboToday } from "@/lib/booking";
import { getActiveAirports } from "@/lib/locations/provider";
import { customerBookingTypeValues } from "@/lib/validation";
import type { CustomerBookingType, VehicleCategoryOption } from "@/lib/types";
import { WhatsAppContact } from "@/components/site/WhatsAppContact";

export const metadata: Metadata = { title: "Book a ride" };
export const dynamic = "force-dynamic";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] ?? "" : v ?? "");

export default async function BookPage({ searchParams }: { searchParams: Promise<Params> }) {
  if (!isSupabaseConfigured()) {
    return (
      <AppShell title="Book your ride">
        <Alert tone="warn">Booking is not available yet: Supabase has not been configured. See docs/PHASE2_SETUP.md.</Alert>
        <WhatsAppContact variant="booking" />
      </AppShell>
    );
  }

  const [user, sp, supabase, airportData] = await Promise.all([
    getCurrentUser(),
    searchParams,
    createClient(),
    getActiveAirports(),
  ]);

  // Prefer get_booking_vehicle_options RPC (includes verified vehicle count, no PII).
  // Fall back to vehicle_categories select if migration 2 hasn't been applied yet.
  const [{ data: rpcCats, error: rpcCatErr }, { data: setting }] = await Promise.all([
    supabase.rpc("get_booking_vehicle_options"),
    supabase.from("admin_settings").select("value").eq("key", "min_lead_hours").maybeSingle(),
  ]);

  let categories: VehicleCategoryOption[] = [];
  let migrationPending = airportData.migrationPending;

  if (!rpcCatErr && Array.isArray(rpcCats)) {
    categories = rpcCats.map((c) => ({
      ...(c as Omit<VehicleCategoryOption, "is_active" | "verified_vehicle_count">),
      is_active: true,
      verified_vehicle_count: Number((c as { verified_vehicle_count?: number }).verified_vehicle_count ?? 0),
    }));
  } else {
    migrationPending = true;
    const { data: fallbackCats } = await supabase
      .from("vehicle_categories")
      .select("id, slug, name, description, max_passengers, luggage_capacity, is_active, sort_order")
      .eq("is_active", true)
      .order("sort_order");
    categories = (fallbackCats ?? []).map((c) => ({
      ...(c as Omit<VehicleCategoryOption, "verified_vehicle_count">),
      verified_vehicle_count: 0,
    }));
  }

  const minLeadHours = Number(setting?.value ?? 2) || 2;
  const rawType = one(sp.type);
  const bookingType: CustomerBookingType = (customerBookingTypeValues as readonly string[]).includes(rawType)
    ? (rawType as CustomerBookingType)
    : "airport_pickup";

  const date = one(sp.date);
  const time = one(sp.time);
  const pax = Number.parseInt(one(sp.passengers), 10);

  const defaults: BookingDefaults = {
    booking_type: bookingType,
    pickup_query: one(sp.pickup).slice(0, 120),
    destination_query: one(sp.destination).slice(0, 120),
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "",
    passengers: String(Number.isFinite(pax) && pax >= 1 && pax <= 40 ? pax : 2),
    contact_name: user?.profile?.full_name ?? "",
    contact_phone: user?.profile?.phone ?? "",
  };

  return (
    <AppShell
      title="Book your ride"
      subtitle="Simple booking without creating an account. Serving Batticaloa to Akkaraipattu & Sri Lanka airports."
      wide
    >
      <WhatsAppContact variant="booking" />
      {migrationPending && (
        <Alert tone="warn">
          Database setup notice: the latest SQL migrations (<code>20261217000001</code> &amp; <code>20261217000002</code>) must be applied in Supabase before guest bookings can be submitted.
        </Alert>
      )}
      {categories.length === 0 ? (
        <Alert tone="warn">No vehicle categories are available right now. Please try again later.</Alert>
      ) : (
        <BookingForm
          categories={categories}
          airports={airportData.airports}
          defaults={defaults}
          minDate={colomboToday()}
          minLeadHours={minLeadHours}
        />
      )}
    </AppShell>
  );
}
