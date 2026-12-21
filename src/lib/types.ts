import type { FareSnapshot } from "@/lib/fare";

export type UserRole = "customer" | "driver" | "admin";
export type AccountStatus = "active" | "suspended";
export type CustomerBookingType = "airport_pickup" | "airport_drop" | "local";
export type BookingType = CustomerBookingType | "city_to_city" | "long_distance" | "custom";
export type BookingStatus =
  | "pending_assignment"
  | "submitted"
  | "awaiting_driver"
  | "driver_assigned"
  | "driver_confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "rejected";

export type CorridorRole = "main_route" | "nearby_connected";
export type LocationPlaceType = "city" | "town" | "suburb" | "village" | "hamlet" | "neighbourhood" | "junction";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  status: AccountStatus;
  created_at: string;
}

export interface VehicleCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  max_passengers: number;
  luggage_capacity: string;
  is_active: boolean;
  sort_order: number;
}

export interface VehicleCategoryOption extends VehicleCategory {
  verified_vehicle_count: number;
}

export interface VehicleCategoryFare {
  vehicle_category_id: string;
  base_fare: number;
  price_per_km: number;
  minimum_fare: number;
  additional_charges: number;
  is_enabled: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceLocation {
  id: string;
  slug: string;
  name_en: string;
  name_ta: string;
  alt_names: string[];
  district: string;
  ds_division: string;
  corridor_role: CorridorRole;
  place_type: LocationPlaceType;
  latitude: number;
  longitude: number;
  provider: string;
  provider_place_id: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface Airport {
  id: string;
  code: string;
  name_en: string;
  name_ta: string;
  city: string;
  latitude: number;
  longitude: number;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
}

export interface Driver {
  id: string;
  full_name: string;
  phone: string;
  license_number: string;
  home_area: string;
  is_verified: boolean;
  is_active: boolean;
  notes: string | null;
  created_at: string;
}

export interface Vehicle {
  id: string;
  vehicle_category_id: string;
  registration_number: string;
  make_model: string;
  seat_capacity: number;
  assigned_driver_id: string | null;
  is_verified: boolean;
  is_active: boolean;
  created_at: string;
}

export interface LocationMeta {
  kind: "location" | "airport";
  slug?: string;
  code?: string;
  name_en: string;
  name_ta?: string;
  district?: string;
  ds_division?: string;
  corridor_role?: CorridorRole;
  city?: string;
  lat: number;
  lon: number;
  provider?: string;
  provider_place_id?: string | null;
}

export interface Booking {
  id: string;
  reference: string;
  customer_id: string | null;
  booking_type: BookingType;
  pickup_location: string;
  destination: string;
  pickup_location_id?: string | null;
  destination_location_id?: string | null;
  airport_id?: string | null;
  pickup_meta?: LocationMeta | null;
  destination_meta?: LocationMeta | null;
  pickup_at: string;
  passengers: number;
  vehicle_category_id: string;
  assigned_driver_id?: string | null;
  assigned_vehicle_id?: string | null;
  confirmed_at?: string | null;
  contact_name: string;
  contact_phone: string;
  contact_email: string | null;
  flight_number: string | null;
  special_instructions: string | null;
  status: BookingStatus;
  estimated_fare: number | null;
  distance_meters?: number | null;
  fare_breakdown?: FareSnapshot | null;
  fare_currency?: "LKR" | null;
  fare_quote_status?: "automatically_calculated" | "manual_quote_required" | "manual_quote_provided";
  cancelled_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingWithCategory extends Booking {
  vehicle_categories: { name: string } | null;
  drivers?: { full_name: string; phone: string } | null;
  vehicles?: { registration_number: string; make_model: string } | null;
}

export interface StatusHistoryRow {
  id: string;
  from_status: BookingStatus | null;
  to_status: BookingStatus;
  note: string | null;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
  booking_id: string | null;
}

export interface TrackBookingResult {
  reference: string;
  status: BookingStatus;
  booking_type: BookingType;
  pickup_location: string;
  destination: string;
  pickup_at: string;
  passengers: number;
  vehicle_category_name: string | null;
  cancelled_reason: string | null;
  updated_at: string;
}

export interface AppUser {
  id: string;
  email: string;
  profile: Profile | null;
}
