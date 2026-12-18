import { z } from "zod";

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{7,18}$/, "Enter a valid phone number, e.g. 077 123 4567 or +94 77 123 4567")
  .refine((val) => val.replace(/[^0-9]/g, "").length >= 9, "Enter at least 9 digits");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters`)
    .transform((s) => (s === "" ? null : s))
    .optional();

const optionalUuid = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : s))
  .refine((s) => s === null || z.string().uuid().safeParse(s).success, "Select a valid verified location")
  .optional()
  .nullable();

const password = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, "Enter your full name").max(100),
    phone,
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    password,
    confirm_password: z.string(),
  })
  .refine((d) => d.password === d.confirm_password, { path: ["confirm_password"], message: "Passwords do not match" });

export const forgotSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
});

export const newPasswordSchema = z
  .object({ password, confirm_password: z.string() })
  .refine((d) => d.password === d.confirm_password, { path: ["confirm_password"], message: "Passwords do not match" });

export const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(100),
  phone,
});

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date")
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), "Choose a valid date");

export const customerBookingTypeValues = ["airport_pickup", "airport_drop", "local"] as const;
export const bookingTypeValues = ["airport_pickup", "airport_drop", "local", "city_to_city", "long_distance", "custom"] as const;

// Guest + corridor booking validation schema (no login, no email required)
export const guestBookingFieldsSchema = z.object({
  booking_type: z.enum(customerBookingTypeValues, { errorMap: () => ({ message: "Choose a booking type" }) }),
  airport_id: optionalUuid,
  pickup_location_id: optionalUuid,
  destination_location_id: optionalUuid,
  date: dateString,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a travel time"),
  flight_number: optionalText(20),
  passengers: z.coerce.number({ invalid_type_error: "Enter passenger count" }).int("Whole numbers only").min(1, "At least 1 passenger").max(40, "Up to 40 passengers"),
  vehicle_category_id: z.string().uuid("Choose a vehicle type"),
  special_instructions: optionalText(1000),
  contact_name: z.string().trim().min(2, "Enter your name").max(100),
  contact_phone: phone,
  contact_email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .transform((s) => (s === "" ? null : s))
    .refine((s) => s === null || z.string().email().safeParse(s).success, "Enter a valid email address")
    .optional(),
  // Honeypot field: must remain empty
  website: z.string().max(0, "Spam check failed").optional(),
});

export const guestBookingSchema = guestBookingFieldsSchema.superRefine((d, ctx) => {
  if (d.booking_type === "airport_pickup") {
    if (!d.airport_id) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["airport_id"], message: "Choose an airport" });
    if (!d.destination_location_id) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["destination_location_id"], message: "Select a verified destination town or village" });
    }
  } else if (d.booking_type === "airport_drop") {
    if (!d.pickup_location_id) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pickup_location_id"], message: "Select a verified pickup town or village" });
    }
    if (!d.airport_id) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["airport_id"], message: "Choose an airport" });
  } else if (d.booking_type === "local") {
    if (!d.pickup_location_id) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["pickup_location_id"], message: "Select a verified pickup town or village" });
    }
    if (!d.destination_location_id) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["destination_location_id"], message: "Select a verified destination town or village" });
    }
    if (d.pickup_location_id && d.destination_location_id && d.pickup_location_id === d.destination_location_id) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["destination_location_id"], message: "Destination must be different from pickup" });
    }
  }
});

export const trackBookingSchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^CG-[A-Z0-9-]+$/, "Enter a valid booking reference, e.g. CG-001001"),
  phone,
});

export const locationAdminSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens only")
    .min(2)
    .max(120),
  name_en: z.string().trim().min(2, "English name is required").max(160),
  name_ta: z.string().trim().max(160).default(""),
  alt_names_text: z.string().trim().max(500).default(""),
  district: z.string().trim().min(2, "District is required").max(80),
  ds_division: z.string().trim().max(100).default(""),
  corridor_role: z.enum(["main_route", "nearby_connected"]),
  place_type: z.enum(["city", "town", "suburb", "village", "hamlet", "neighbourhood", "junction"]),
  latitude: z.coerce.number().min(5.5, "Latitude must be inside Sri Lanka").max(10.0, "Latitude must be inside Sri Lanka"),
  longitude: z.coerce.number().min(79.4, "Longitude must be inside Sri Lanka").max(82.1, "Longitude must be inside Sri Lanka"),
  provider: z.string().trim().min(2).max(60).default("admin_manual"),
  provider_place_id: z.string().trim().max(120).optional().nullable(),
  is_active: z.boolean().default(true),
});

export const airportAdminSchema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().toUpperCase().min(2).max(10),
  name_en: z.string().trim().min(2).max(160),
  name_ta: z.string().trim().max(160).default(""),
  city: z.string().trim().min(2).max(100),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  is_active: z.boolean().default(true),
  is_default: z.boolean().default(false),
});

export const driverAdminSchema = z.object({
  id: z.string().uuid().optional(),
  full_name: z.string().trim().min(2).max(100),
  phone,
  license_number: z.string().trim().max(40).default(""),
  home_area: z.string().trim().max(100).default(""),
  is_verified: z.boolean().default(false),
  is_active: z.boolean().default(true),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const vehicleAdminSchema = z.object({
  id: z.string().uuid().optional(),
  vehicle_category_id: z.string().uuid("Select a vehicle category"),
  registration_number: z.string().trim().toUpperCase().min(3).max(24),
  make_model: z.string().trim().min(2).max(100),
  seat_capacity: z.coerce.number().int().min(1).max(60),
  assigned_driver_id: optionalUuid,
  is_verified: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export const vehicleCategoryAdminSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/).min(2).max(60),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).default(""),
  max_passengers: z.coerce.number().int().min(1).max(60),
  luggage_capacity: z.string().trim().max(80).default(""),
  sort_order: z.coerce.number().int().min(0).max(1000).default(10),
  is_active: z.boolean().default(true),
});

export type GuestBookingInput = z.infer<typeof guestBookingSchema>;
