const guestBookingFields = [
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

export function extractGuestBookingInput(formData: FormData): Record<string, string> {
  return Object.fromEntries(guestBookingFields.map((key) => [key, String(formData.get(key) ?? "")]));
}
