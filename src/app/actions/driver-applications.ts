"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { formString, friendlyDbError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/action-state";

const reviewSchema = z.object({
  application_id: z.string().uuid(),
  status: z.enum(["pending_review", "under_verification", "approved", "rejected"]),
  rejection_reason: z.string().trim().max(1000).optional(),
}).superRefine((value, context) => {
  if (value.status === "rejected" && !value.rejection_reason) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["rejection_reason"], message: "Add a reason for rejection." });
  }
});

export async function reviewDriverApplication(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin("/admin/driver-applications");
  const parsed = reviewSchema.safeParse({
    application_id: formString(formData, "application_id"),
    status: formString(formData, "status"),
    rejection_reason: formString(formData, "rejection_reason"),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please choose a valid status and provide a rejection reason when rejecting.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_driver_application", {
    p_application_id: parsed.data.application_id,
    p_status: parsed.data.status,
    p_rejection_reason: parsed.data.rejection_reason || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error, "Could not update this application.") };

  revalidatePath("/admin/driver-applications");
  revalidatePath(`/admin/driver-applications/${parsed.data.application_id}`);
  revalidatePath("/admin/fleet");
  revalidatePath("/admin/bookings");
  revalidatePath("/book");
  return {
    ok: true,
    message:
      parsed.data.status === "approved"
        ? "Application approved. The existing driver and vehicle records were activated or reused."
        : "Application status updated.",
  };
}
