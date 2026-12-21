import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppShell } from "@/components/site/AppShell";
import { AccountNav } from "@/components/site/Nav";
import { CancelBookingForm } from "@/components/forms/ActionButtons";
import { Alert } from "@/components/ui/Alert";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tracking } from "@/components/ui/Tracking";
import { FareBreakdownDetails, ManualFareQuoteDetails, formatLkr } from "@/components/ui/FareBreakdown";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { bookingTypeLabels, describeCancellation, formatDateTime, statusMeta } from "@/lib/booking";
import type { BookingWithCategory, StatusHistoryRow } from "@/lib/types";

export const metadata: Metadata = { title: "Booking details" };

export default async function BookingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/account/bookings/${id}`);
  if (!z.string().uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  // RLS also restricts this to the customer's own bookings.
  const { data } = await supabase.from("bookings").select("*, vehicle_categories(name)").eq("id", id).eq("customer_id", user.id).maybeSingle();
  if (!data) notFound();
  const booking = data as BookingWithCategory;

  const [{ data: historyRows }, { data: setting }] = await Promise.all([
    supabase.from("booking_status_history").select("id, from_status, to_status, note, created_at").eq("booking_id", id).order("created_at", { ascending: true }),
    supabase.from("admin_settings").select("value").eq("key", "cancellation_cutoff_hours").maybeSingle(),
  ]);
  const history = (historyRows ?? []) as StatusHistoryRow[];
  const cutoff = Number(setting?.value ?? 12) || 12;
  const cancel = describeCancellation(booking.status, booking.pickup_at, cutoff);
  const canTryCancel = !["completed", "cancelled", "rejected", "in_progress"].includes(booking.status);

  return (
    <AppShell title={`Booking ${booking.reference}`} subtitle={`${booking.pickup_location} → ${booking.destination}`}>
      <AccountNav active="trips" />
      {sp.new === "1" && (
        <Alert tone="success">
          <strong>Booking received.</strong> Your reference is <strong>{booking.reference}</strong>. We will review it and assign a driver. Fare and driver details will appear here.
        </Alert>
      )}

      <section className="panel">
        <div className="panel-head">
          <h2>Progress</h2>
          <StatusBadge status={booking.status} />
        </div>
        <Tracking status={booking.status} cancelledReason={booking.cancelled_reason} />
      </section>

      <section className="panel">
        <h2>Trip details</h2>
        <dl className="detail-grid">
          <dt>Reference</dt>
          <dd>{booking.reference}</dd>
          <dt>Trip type</dt>
          <dd>{bookingTypeLabels[booking.booking_type]}</dd>
          <dt>Pickup</dt>
          <dd>{booking.pickup_location}</dd>
          <dt>Destination</dt>
          <dd>{booking.destination}</dd>
          <dt>Pickup time</dt>
          <dd>{formatDateTime(booking.pickup_at)} (Sri Lanka time)</dd>
          <dt>Passengers</dt>
          <dd>{booking.passengers}</dd>
          <dt>Vehicle</dt>
          <dd>{booking.vehicle_categories?.name ?? "—"}</dd>
          {booking.flight_number && (
            <>
              <dt>Flight</dt>
              <dd>{booking.flight_number}</dd>
            </>
          )}
          <dt>Contact</dt>
          <dd>
            {booking.contact_name}, {booking.contact_phone}, {booking.contact_email}
          </dd>
          {booking.special_instructions && (
            <>
              <dt>Instructions</dt>
              <dd>{booking.special_instructions}</dd>
            </>
          )}
          <dt>Fare</dt>
          <dd>
            {booking.fare_breakdown?.status === "automatically_calculated"
              ? formatLkr(booking.fare_breakdown.finalFare)
              : booking.estimated_fare === null
                ? "Manual quotation required"
                : formatLkr(Number(booking.estimated_fare))}
          </dd>
          <dt>Booked on</dt>
          <dd>{formatDateTime(booking.created_at)}</dd>
        </dl>
      </section>

      {booking.fare_breakdown?.status === "automatically_calculated" && (
        <section className="panel fare-result">
          <h2>Fare breakdown</h2>
          <FareBreakdownDetails breakdown={booking.fare_breakdown} />
        </section>
      )}

      {booking.fare_breakdown?.status === "manual_quote_provided" && (
        <section className="panel fare-result">
          <h2>Manual quotation</h2>
          <ManualFareQuoteDetails breakdown={booking.fare_breakdown} />
        </section>
      )}

      {history.length > 0 && (
        <section className="panel">
          <h2>History</h2>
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
      )}

      {canTryCancel && (
        <section className="panel">
          <h2>Need to cancel?</h2>
          <CancelBookingForm bookingId={booking.id} allowed={cancel.allowed} hint={cancel.hint} />
        </section>
      )}
    </AppShell>
  );
}
