import { z } from "zod";

export const applicationStatuses = ["pending_review", "under_verification", "approved", "rejected"] as const;
export type DriverApplicationStatus = (typeof applicationStatuses)[number];

export const applicationStatusLabels: Record<DriverApplicationStatus, string> = {
  pending_review: "Pending Review",
  under_verification: "Under Verification",
  approved: "Approved",
  rejected: "Rejected",
};

export const applicationFileSlots = [
  "license_front",
  "license_back",
  "nic_front",
  "nic_back",
  "profile_photo",
  "vehicle_front",
  "vehicle_back",
  "vehicle_interior",
] as const;
export type ApplicationFileSlot = (typeof applicationFileSlots)[number];

export const requiredApplicationFileSlots: ApplicationFileSlot[] = [
  "license_front",
  "license_back",
  "nic_front",
  "nic_back",
];

export const applicationFileLabels: Record<ApplicationFileSlot, string> = {
  license_front: "Driving licence — front",
  license_back: "Driving licence — back",
  nic_front: "NIC — front",
  nic_back: "NIC — back",
  profile_photo: "Driver profile photo",
  vehicle_front: "Vehicle front photo",
  vehicle_back: "Vehicle back photo",
  vehicle_interior: "Vehicle interior photo",
};

const phone = z
  .string()
  .trim()
  .min(9)
  .max(20)
  .regex(/^\+?[0-9][0-9\s()-]{7,18}$/, "Enter a valid phone number.")
  .refine((value) => value.replace(/[^0-9]/g, "").length >= 9, "Enter at least 9 digits.");

export const driverApplicationSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name.").max(100),
  phone,
  whatsapp_number: phone,
  home_area: z.string().trim().min(2, "Enter your home town or area.").max(100),
  vehicle_category_id: z.string().uuid("Choose a vehicle type."),
  vehicle_seat_capacity: z.number().int().min(1).max(60),
  vehicle_registration_number: z.string().trim().toUpperCase().min(3).max(24),
  vehicle_make_model: z.string().trim().min(2).max(100),
  airport_pickup: z.boolean(),
  airport_drop: z.boolean(),
  preferred_service_areas: z.array(z.string().trim().min(2).max(80)).min(1).max(10),
  available_days: z.array(z.enum(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"])).min(1),
  terms_accepted: z.literal(true, { errorMap: () => ({ message: "Please accept the terms and conditions." }) }),
  accuracy_confirmed: z.literal(true, { errorMap: () => ({ message: "Please confirm your information is accurate." }) }),
  website: z.string().max(0).optional(),
}).refine((value) => value.airport_pickup || value.airport_drop, {
  path: ["airport_pickup"],
  message: "Choose at least one airport service.",
});

export type DriverApplicationInput = z.infer<typeof driverApplicationSchema>;

export function isApplicationFileSlot(value: string): value is ApplicationFileSlot {
  return (applicationFileSlots as readonly string[]).includes(value);
}

export function isValidFileSignature(slot: ApplicationFileSlot, mimeType: string, bytes: Uint8Array): boolean {
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "application/pdf") {
    return requiredApplicationFileSlots.includes(slot) && new TextDecoder().decode(bytes.subarray(0, 5)) === "%PDF-";
  }
  return false;
}

export function sanitizeFileName(name: string): string {
  return name
    .replace(/[\\/]/g, "_")
    .replace(/[^\p{L}\p{N}._ -]/gu, "")
    .trim()
    .slice(0, 120) || "upload";
}
