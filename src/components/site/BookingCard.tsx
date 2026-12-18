import { StatusBadge } from "@/components/ui/StatusBadge";
import { bookingTypeLabels, formatDateTime } from "@/lib/booking";
import type { BookingWithCategory } from "@/lib/types";

export function BookingCard({ booking, href }: { booking: BookingWithCategory; href: string }) {
  return (
    <a href={href} className="trip-card">
      <div className="trip-top">
        <span className="trip-ref">{booking.reference}</span>
        <StatusBadge status={booking.status} />
      </div>
      <p className="trip-route">
        {booking.pickup_location} <span aria-hidden="true">→</span> {booking.destination}
      </p>
      <p className="trip-meta">
        {formatDateTime(booking.pickup_at)} · {bookingTypeLabels[booking.booking_type]} · {booking.passengers} passenger{booking.passengers === 1 ? "" : "s"}
        {booking.vehicle_categories?.name ? ` · ${booking.vehicle_categories.name}` : ""}
      </p>
    </a>
  );
}
