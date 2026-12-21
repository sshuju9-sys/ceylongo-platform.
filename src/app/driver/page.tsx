import type { Metadata } from "next";
import { Alert } from "@/components/ui/Alert";
import { AppShell } from "@/components/site/AppShell";
import { DriverAvailabilityForm, DriverOfferResponseForm } from "@/components/forms/DriverPortalForms";
import type { DriverVehicleOption } from "@/components/forms/DriverPortalForms";
import { formatDateTime } from "@/lib/booking";
import { requireDriver } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Driver Portal" };
export const dynamic = "force-dynamic";

type OfferRow = {
  id: string;
  booking_id: string;
  vehicle_id: string;
  status: "offered" | "accepted" | "rejected" | "cancelled" | "expired";
  offered_at: string;
  expires_at: string;
  rejection_reason: string | null;
};

type TripRow = {
  id: string;
  reference: string;
  status: string;
  pickup_location: string;
  destination: string;
  pickup_at: string;
  passengers: number;
  estimated_fare: number | null;
  vehicle_categories: { name: string } | null;
};

export default async function DriverDashboardPage() {
  const user = await requireDriver("/driver");
  const firstName = (user.profile?.full_name || "Driver").split(" ")[0];
  const supabase = await createClient();
  const { data: driver, error: driverError } = await supabase
    .from("drivers")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (driverError) {
    return (
      <AppShell title={`Welcome, ${firstName}`} subtitle="Your CeylonGo driver workspace." wide>
        <Alert tone="error">Could not load your verified driver profile. Contact an administrator.</Alert>
      </AppShell>
    );
  }
  if (!driver) {
    return (
      <AppShell title={`Welcome, ${firstName}`} subtitle="Your CeylonGo driver workspace." wide>
        <Alert tone="warn">Your account is not linked to an active, verified fleet driver record. Contact an administrator.</Alert>
      </AppShell>
    );
  }

  const [availabilityResult, vehicleResult, offersResult, assignedTripsResult] = await Promise.all([
    supabase
      .from("driver_availability")
      .select("is_online, current_vehicle_id, available_until")
      .eq("driver_id", driver.id)
      .maybeSingle(),
    supabase
      .from("vehicles")
      .select("id, registration_number, make_model, seat_capacity, vehicle_categories(name)")
      .eq("is_active", true)
      .eq("is_verified", true)
      .order("registration_number"),
    supabase
      .from("driver_booking_offers")
      .select("id, booking_id, vehicle_id, status, offered_at, expires_at, rejection_reason")
      .eq("driver_id", driver.id)
      .order("offered_at", { ascending: false })
      .limit(100),
    supabase
      .from("bookings")
      .select("id, reference, status, pickup_location, destination, pickup_at, passengers, estimated_fare, vehicle_categories(name)")
      .eq("assigned_driver_id", driver.id)
      .in("status", ["driver_assigned", "driver_confirmed", "in_progress", "completed"])
      .order("pickup_at", { ascending: true })
      .limit(100),
  ]);

  if (availabilityResult.error || vehicleResult.error || offersResult.error || assignedTripsResult.error) {
    return (
      <AppShell title={`Welcome, ${firstName}`} subtitle="Your CeylonGo driver workspace." wide>
        <Alert tone="error">Could not load driver availability, vehicles, or trip offers. Verify the Driver Portal migration and RLS policies.</Alert>
      </AppShell>
    );
  }

  const availability = availabilityResult.data;
  const vehicles: DriverVehicleOption[] = (vehicleResult.data ?? []).map((vehicle) => ({
    id: vehicle.id,
    registration_number: vehicle.registration_number,
    make_model: vehicle.make_model,
    seat_capacity: vehicle.seat_capacity,
    vehicle_categories: vehicle.vehicle_categories[0] ?? null,
  }));
  const offers = (offersResult.data ?? []) as OfferRow[];
  const activeOfferIds = offers
    .filter((offer) => offer.status === "offered")
    .map((offer) => offer.booking_id);
  const uniqueBookingIds = Array.from(new Set(activeOfferIds));
  const tripsResult = uniqueBookingIds.length
    ? await supabase
        .from("bookings")
        .select("id, reference, status, pickup_location, destination, pickup_at, passengers, estimated_fare, vehicle_categories(name)")
        .in("id", uniqueBookingIds)
    : { data: [], error: null };

  if (tripsResult.error) {
    return (
      <AppShell title={`Welcome, ${firstName}`} subtitle="Your CeylonGo driver workspace." wide>
        <Alert tone="error">Could not load the booking details for your trip offers.</Alert>
      </AppShell>
    );
  }

  const trips = (tripsResult.data ?? []) as TripRow[];
  const tripById = new Map(trips.map((trip) => [trip.id, trip]));
  const pendingOffers = offers.filter((offer) => offer.status === "offered");
  const assignedTrips = (assignedTripsResult.data ?? [])
    .map((trip) => ({
      id: trip.id,
      reference: trip.reference,
      status: trip.status,
      pickup_location: trip.pickup_location,
      destination: trip.destination,
      pickup_at: trip.pickup_at,
      passengers: trip.passengers,
      estimated_fare: trip.estimated_fare,
      vehicle_categories: trip.vehicle_categories[0] ?? null,
    }))
    .filter((trip) => trip.status !== "driver_assigned" || !pendingOffers.some((offer) => offer.booking_id === trip.id));
  const history = offers.filter((offer) => ["rejected", "expired", "cancelled"].includes(offer.status));

  return (
    <AppShell title={`Welcome, ${firstName}`} subtitle="Your CeylonGo driver workspace." wide>
      <nav className="subnav driver-nav" aria-label="Driver portal">
        <a href="#overview">Overview</a>
        <a href="#availability">Availability</a>
        <a href="#requests">Trip requests</a>
        <a href="#assigned-trips">Assigned trips</a>
        <a href="#trip-history">Trip history</a>
      </nav>

      <section id="overview" className="stat-row driver-stats" aria-label="Driver overview">
        <div className="stat">
          <strong>{availability?.is_online ? "Online" : "Offline"}</strong>
          <span>Availability status</span>
        </div>
        <div className="stat">
          <strong>{pendingOffers.length}</strong>
          <span>Open trip offers</span>
        </div>
        <div className="stat">
          <strong>{assignedTrips.length}</strong>
          <span>Assigned trips</span>
        </div>
      </section>

      <section id="availability" className="panel driver-panel">
        <h2>Availability</h2>
        <p className="muted-text">
          Only verified active vehicles and your current online status are considered for automatic dispatch.
        </p>
        <div className="driver-control-row">
          <span className={`badge ${availability?.is_online ? "badge-good" : "badge-muted"}`}>
            {availability?.is_online ? "Online" : "Offline"}
          </span>
          <DriverAvailabilityForm
            isOnline={availability?.is_online ?? false}
            currentVehicleId={availability?.current_vehicle_id ?? null}
            vehicles={vehicles}
          />
        </div>
      </section>

      <section id="requests" className="panel driver-panel">
        <h2>Trip request inbox</h2>
        {pendingOffers.length === 0 ? (
          <div className="empty-state"><p>No open trip offers.</p></div>
        ) : (
          <div className="trip-list">
            {pendingOffers.map((offer) => {
              const trip = tripById.get(offer.booking_id);
              if (!trip) return null;
              return (
                <article key={offer.id} className="panel">
                  <div className="panel-head">
                    <div>
                      <h3>{trip.reference}</h3>
                      <p>{trip.pickup_location} → {trip.destination}</p>
                    </div>
                    <span className="badge badge-warn">Respond by {formatDateTime(offer.expires_at)}</span>
                  </div>
                  <dl className="detail-grid">
                    <dt>Pickup time</dt><dd>{formatDateTime(trip.pickup_at)} (Sri Lanka time)</dd>
                    <dt>Passengers</dt><dd>{trip.passengers}</dd>
                    <dt>Vehicle category</dt><dd>{trip.vehicle_categories?.name ?? "—"}</dd>
                    <dt>Estimated fare</dt><dd>{trip.estimated_fare === null ? "Manual quotation required" : `LKR ${Number(trip.estimated_fare).toLocaleString("en-LK")}`}</dd>
                  </dl>
                  <DriverOfferResponseForm offerId={offer.id} />
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section id="assigned-trips" className="panel driver-panel">
        <h2>Assigned trips</h2>
        {assignedTrips.length === 0 ? (
          <div className="empty-state"><p>No accepted trips.</p></div>
        ) : (
          <div className="trip-list">
            {assignedTrips.map((trip) => (
              <article key={trip.id} className="panel">
                <div className="panel-head">
                  <h3>{trip.reference}</h3>
                  <span className="badge badge-good">{trip.status.replaceAll("_", " ")}</span>
                </div>
                <p>{trip.pickup_location} → {trip.destination}</p>
                <p className="muted-text">{formatDateTime(trip.pickup_at)} (Sri Lanka time) · {trip.passengers} passengers</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="trip-history" className="panel driver-panel">
        <h2>Offer history</h2>
        {history.length === 0 ? (
          <div className="empty-state"><p>No rejected, expired, or cancelled offers.</p></div>
        ) : (
          <ul className="note-list">
            {history.map((offer) => (
              <li key={offer.id}>
                <strong>{offer.status.replaceAll("_", " ")}</strong>
                {offer.rejection_reason && <span>{offer.rejection_reason}</span>}
                <small>{formatDateTime(offer.offered_at)}</small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
