import type { BookingStatus, BookingType, CustomerBookingType } from "./types";

export const COLOMBO_TZ = "Asia/Colombo";
// Sri Lanka has a single fixed offset (UTC+05:30, no daylight saving).
const COLOMBO_OFFSET = "+05:30";

export const customerBookingTypes: {
  value: CustomerBookingType;
  label: string;
  labelTa: string;
  subtitle: string;
  subtitleTa: string;
}[] = [
  {
    value: "airport_pickup",
    label: "Airport Pickup",
    labelTa: "விமான நிலையப் பிக்கப்",
    subtitle: "From airport to your town or village",
    subtitleTa: "விமான நிலையத்திலிருந்து உங்கள் ஊருக்கு",
  },
  {
    value: "airport_drop",
    label: "Airport Drop",
    labelTa: "விமான நிலைய டிராப்",
    subtitle: "From your town or village to airport",
    subtitleTa: "உங்கள் ஊரிலிருந்து விமான நிலையத்திற்கு",
  },
  {
    value: "local",
    label: "Local Travel",
    labelTa: "உள்ளூர் பயணம்",
    subtitle: "Between towns & villages (Batticaloa – Akkaraipattu)",
    subtitleTa: "மட்டக்களப்பு – அக்கரைப்பற்று ஊர்களுக்கு இடையே",
  },
];

export const bookingTypeLabels: Record<BookingType, string> = {
  airport_pickup: "Airport Pickup",
  airport_drop: "Airport Drop",
  local: "Local Travel",
  city_to_city: "City to city",
  long_distance: "Long-distance trip",
  custom: "Custom trip",
};

export const bookingTypeLabelsTa: Record<BookingType, string> = {
  airport_pickup: "விமான நிலையப் பிக்கப்",
  airport_drop: "விமான நிலைய டிராப்",
  local: "உள்ளூர் பயணம்",
  city_to_city: "நகரங்களுக்கு இடையே",
  long_distance: "தூரப் பயணம்",
  custom: "விசேட பயணம்",
};

export const bookingTypeOptions = customerBookingTypes.map((t) => ({
  value: t.value,
  label: t.label,
}));

export type Tone = "info" | "warn" | "good" | "bad" | "muted";

export const statusMeta: Record<BookingStatus, { label: string; labelTa: string; tone: Tone }> = {
  pending_assignment: { label: "Pending assignment", labelTa: "ஒதுக்கீட்டிற்காக காத்திருக்கிறது", tone: "warn" },
  submitted: { label: "Request submitted", labelTa: "கோரிக்கை சமர்ப்பிக்கப்பட்டது", tone: "info" },
  awaiting_driver: { label: "Finding driver", labelTa: "சாரதி தேடப்படுகிறது", tone: "warn" },
  driver_assigned: { label: "Driver assigned", labelTa: "சாரதி ஒதுக்கப்பட்டுள்ளார்", tone: "info" },
  driver_confirmed: { label: "Booking confirmed", labelTa: "முன்பதிவு உறுதிப்படுத்தப்பட்டது", tone: "good" },
  in_progress: { label: "Trip in progress", labelTa: "பயணம் நடைபெறுகிறது", tone: "good" },
  completed: { label: "Trip completed", labelTa: "பயணம் முடிந்தது", tone: "good" },
  cancelled: { label: "Cancelled", labelTa: "ரத்து செய்யப்பட்டது", tone: "bad" },
  rejected: { label: "Declined", labelTa: "நிராகரிக்கப்பட்டது", tone: "bad" },
};

export const trackingSteps: BookingStatus[] = [
  "pending_assignment",
  "driver_assigned",
  "driver_confirmed",
  "in_progress",
  "completed",
];

export function trackingStepIndex(status: BookingStatus): number {
  if (status === "submitted" || status === "awaiting_driver") return 0;
  return trackingSteps.indexOf(status);
}

export const closedStatuses: BookingStatus[] = ["completed", "cancelled", "rejected"];

export function isClosed(status: BookingStatus): boolean {
  return closedStatuses.includes(status);
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: COLOMBO_TZ }).format(new Date(iso));
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-LK", { dateStyle: "medium", timeZone: COLOMBO_TZ }).format(new Date(iso));
}

/** Combine a local Sri Lanka date (YYYY-MM-DD) and time (HH:MM) into an ISO instant. */
export function toPickupIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00${COLOMBO_OFFSET}`).toISOString();
}

/** Today's date in Sri Lanka as YYYY-MM-DD. */
export function colomboToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: COLOMBO_TZ }).format(new Date());
}

/** Start and end UTC ISO instants for a specific YYYY-MM-DD date in Asia/Colombo. */
export function colomboDayRangeIso(dateStr: string): { start: string; end: string } {
  const start = new Date(`${dateStr}T00:00:00${COLOMBO_OFFSET}`).toISOString();
  const end = new Date(new Date(start).getTime() + 24 * 60 * 60 * 1000).toISOString();
  return { start, end };
}

/** Start of today in Sri Lanka as an ISO instant. */
export function colomboDayStartIso(): string {
  return new Date(`${colomboToday()}T00:00:00${COLOMBO_OFFSET}`).toISOString();
}

/** Start of tomorrow in Sri Lanka as an ISO instant. */
export function colomboDayEndIso(): string {
  return new Date(new Date(colomboDayStartIso()).getTime() + 24 * 60 * 60 * 1000).toISOString();
}

/** Only follow same-site relative redirects. */
export function safeNext(next: string | null | undefined, fallback = "/account"): string {
  if (typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")) {
    return next;
  }
  return fallback;
}

/** UI hint only. The database function cancel_booking() is the authority. */
export function describeCancellation(status: BookingStatus, pickupIso: string, cutoffHours: number): { allowed: boolean; hint: string } {
  if (isClosed(status)) return { allowed: false, hint: "This booking can no longer be cancelled." };
  if (status === "in_progress") return { allowed: false, hint: "Trips in progress cannot be cancelled online." };
  if (status === "submitted" || status === "pending_assignment") {
    return { allowed: true, hint: "You can cancel until the booking is reviewed and assigned." };
  }
  const hoursLeft = (new Date(pickupIso).getTime() - Date.now()) / 3_600_000;
  if (hoursLeft >= cutoffHours) return { allowed: true, hint: `Free cancellation until ${cutoffHours} hours before pickup.` };
  return { allowed: false, hint: `Online cancellation closes ${cutoffHours} hours before pickup. Please contact us.` };
}
