import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/site/AppShell";
import { AdminNav } from "@/components/site/Nav";
import {
  AdminAssignBookingForm,
  AdminBookingStatusForm,
  type VerifiedDriverOption,
  type VerifiedVehicleOption,
} from "@/components/forms/ActionButtons";
import { CorridorMap } from "@/components/maps/CorridorMap";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tracking } from "@/components/ui/Tracking";
import { createClient } from "@/lib/supabase/server";
import { bookingTypeLabels, formatDateTime, statusMeta } from "@/lib/booking";
import type { BookingWithCategory, Driver, StatusHistoryRow, Vehicle } from "@/lib/types";

export const metadata: Metadata = { title: "Booking (admin)" };
export const dynamic = "force-dynamic";

export default async function AdminBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  let { data, error } = await supabase
    .from("bookings")
    .select("*, vehicle_categories(name), drivers(full_name, phone), vehicles(registration_number, make_model)")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    const fallback = await supabase.from("bookings").select("*, vehicle_categories(name)").eq("id", id).maybeSingle();
    data = fallback.data;
  }
  if (!data) notFound();
  const booking = data as BookingWithCategory;

  const windowStart = new Date(new Date(booking.pickup_at).getTime() - 3 * 3_600_000).toISOString();
  const windowEnd = new Date(new Date(booking.pickup_at).getTime() + 3 * 3_600_000).toISOString();

  const [{ data: historyRows }, { data: customer }, { data: driverRows }, { data: vehicleRows }, { data: conflictRows }] = await Promise.all([
    supabase
      .from("booking_status_history")
      .select("id, from_status, to_status, note, created_at")
      .eq("booking_id", id)
      .order("created_at", { ascending: true }),
    booking.customer_id
      ? supabase.from("profiles").select("full_name, phone").eq("id", booking.customer_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("drivers").select("*").eq("is_verified", true).eq("is_active", true).order("full_name"),
    supabase
      .from("vehicles")
      .select("*, vehicle_categories(name)")
      .eq("is_verified", true)
      .eq("is_active", true)
      .order("registration_number"),
    supabase
      .from("bookings")
      .select("id, reference, assigned_driver_id, assigned_vehicle_id")
      .neq("id", booking.id)
      .in("status", ["driver_assigned", "driver_confirmed", "in_progress"])
      .gte("pickup_at", windowStart)
      .lte("pickup_at", windowEnd),
  ]);

  const history = (historyRows ?? []) as StatusHistoryRow[];
  const conflicts = (conflictRows ?? []) as Array<{
    id: string;
    reference: string;
    assigned_driver_id: string | null;
    assigned_vehicle_id: string | null;
  }>;

  const driverOptions: VerifiedDriverOption[] = ((driverRows ?? []) as Driver[]).map((d) => ({
    id: d.id,
    full_name: d.full_name,
    phone: d.phone,
    home_area: d.home_area,
    busyRef: conflicts.find((c) => c.assigned_driver_id === d.id)?.reference ?? null,
  }));

  const vehicleOptions: VerifiedVehicleOption[] = ((vehicleRows ?? []) as (Vehicle & { vehicle_categories?: { name: string } | null })[]).map(
    (v) => ({
      id: v.id,
      registration_number: v.registration_number,
      make_model: v.make_model,
      seat_capacity: v.seat_capacity,
      assigned_driver_id: v.assigned_driver_id,
      category_name: v.vehicle_categories?.name ?? "—",
      busyRef: conflicts.find((c) => c.assigned_vehicle_id === v.id)?.reference ?? null,
    })
  );

  return (
    <AppShell title={`Booking ${booking.reference}`} subtitle={`${booking.pickup_location} → ${booking.destination}`} wide>
      <AdminNav active="bookings" />
      <p>
        <a href="/admin/bookings">← All bookings</a>
      </p>

      <section className="panel">
        <div className="panel-head">
          <h2>Status</h2>
          <StatusBadge status={booking.status} />
        </div>
        <Tracking status={booking.status} cancelledReason={booking.cancelled_reason} />
      </section>

      <section className="panel">
        <h2>Assign Verified Driver &amp; Vehicle</h2>
        <p className="muted-text">
          Only verified, active drivers and vehicles can be assigned. Conflicting assignments within ±3 hours are blocked automatically.
        </p>
        <AdminAssignBookingForm
          bookingId={booking.id}
          passengers={booking.passengers}
          currentDriverId={booking.assigned_driver_id}
          currentVehicleId={booking.assigned_vehicle_id}
          currentStatus={booking.status}
          drivers={driverOptions}
          vehicles={vehicleOptions}
        />
      </section>

      <section className="panel">
        <h2>Update Status</h2>
        <AdminBookingStatusForm bookingId={booking.id} current={booking.status} />
      </section>

      <section className="panel">
        <h2>Trip &amp; Contact Details</h2>
        <div className="booking-route-layout">
          <dl className="detail-grid">
            <dt>Booking type</dt>
            <dd>{bookingTypeLabels[booking.booking_type]}</dd>
            <dt>Pickup</dt>
            <dd>{booking.pickup_location}</dd>
            <dt>Destination</dt>
            <dd>{booking.destination}</dd>
            <dt>Travel date &amp; time</dt>
            <dd>{formatDateTime(booking.pickup_at)} (Sri Lanka time)</dd>
            <dt>Passengers</dt>
            <dd>{booking.passengers}</dd>
            <dt>Vehicle type</dt>
            <dd>{booking.vehicle_categories?.name ?? "—"}</dd>
            <dt>Assigned driver</dt>
            <dd>{booking.drivers ? `${booking.drivers.full_name} (${booking.drivers.phone})` : "Not assigned yet"}</dd>
            <dt>Assigned vehicle</dt>
            <dd>{booking.vehicles ? `${booking.vehicles.registration_number} · ${booking.vehicles.make_model}` : "Not assigned yet"}</dd>
            {booking.flight_number && (
              <>
                <dt>Flight</dt>
                <dd>{booking.flight_number}</dd>
              </>
            )}
            <dt>Customer</dt>
            <dd>
              {booking.contact_name} · {booking.contact_phone}
              {booking.contact_email ? ` · ${booking.contact_email}` : ""}
            </dd>
            <dt>Booking mode</dt>
            <dd>
              {booking.customer_id
                ? customer
                  ? `Registered (${customer.full_name || "—"})`
                  : "Registered account"
                : "Guest booking (no account)"}
            </dd>
            {booking.special_instructions && (
              <>
                <dt>Instructions</dt>
                <dd>{booking.special_instructions}</dd>
              </>
            )}
            <dt>Booked on</dt>
            <dd>{formatDateTime(booking.created_at)}</dd>
          </dl>

          <CorridorMap
            pickup={
              booking.pickup_meta?.lat && booking.pickup_meta?.lon
                ? { label: booking.pickup_meta.name_en, lat: booking.pickup_meta.lat, lon: booking.pickup_meta.lon, kind: "pickup" }
                : null
            }
            destination={
              booking.destination_meta?.lat && booking.destination_meta?.lon
                ? { label: booking.destination_meta.name_en, lat: booking.destination_meta.lat, lon: booking.destination_meta.lon, kind: "destination" }
                : null
            }
          />
        </div>
      </section>

      <section className="panel">
        <h2>Status History</h2>
        <ul className="note-list">
          {history.map((h) => (
            <li key={h.id}>
              <strong>{statusMeta[h.to_status].label}</strong>
              {h.note && <span>{h.note}</span>}
              <small>{formatDateTime(h.created_at)}</small>
            </li>
          ))}
        </ul>
      </section>
    </AppShell>
  );
}
