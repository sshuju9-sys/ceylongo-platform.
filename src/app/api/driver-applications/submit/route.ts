import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { driverApplicationSchema, requiredApplicationFileSlots } from "@/lib/driver-applications";
import { hashAccessCode, isDriverApplicationBackendConfigured, matchesAccessCode } from "@/lib/driver-application-security";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isDriverApplicationBackendConfigured()) {
    return NextResponse.json({ error: "Applications are temporarily unavailable. Please try again later." }, { status: 503 });
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid application details." }, { status: 400 });
  }
  const record = body as Record<string, unknown>;
  const id = record.applicationId;
  const accessCode = record.accessCode;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
    typeof accessCode !== "string" ||
    accessCode.length < 40
  ) {
    return NextResponse.json({ error: "Application session expired. Please start again." }, { status: 400 });
  }

  const { applicationId: _id, accessCode: _code, ...input } = record;
  const parsed = driverApplicationSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check your application details." }, { status: 400 });
  }
  const supabase = createAdminClient();
  const submittedHash = hashAccessCode(accessCode);
  const { data: draft, error: draftError } = await supabase
    .from("driver_applications")
    .select("id, status, access_token_hash, files, reference, created_at")
    .eq("id", id)
    .maybeSingle();
  if (draftError) {
    console.error("[driver-application:submit]", draftError.message);
    return NextResponse.json({ error: "Could not verify this application session." }, { status: 500 });
  }
  if (
    !draft
  ) {
    return NextResponse.json({ error: "Application session expired. Please start again." }, { status: 403 });
  }
  if (!matchesAccessCode(draft.access_token_hash, accessCode)) {
    return NextResponse.json({ error: "Application session expired. Please start again." }, { status: 403 });
  }
  if (draft.status !== "draft" && draft.reference) {
    return NextResponse.json({ reference: draft.reference, accessCode });
  }
  if (draft.status !== "draft") {
    return NextResponse.json({ error: "Application session expired. Please start again." }, { status: 403 });
  }
  if (Date.now() - new Date(draft.created_at).getTime() > 24 * 60 * 60 * 1000) {
    return NextResponse.json({ error: "This application session expired. Please start a new application." }, { status: 410 });
  }

  const files = (draft.files ?? {}) as Record<string, { path: string; name: string; contentType: string }>;
  if (requiredApplicationFileSlots.some((slot) => !files[slot]?.path)) {
    return NextResponse.json({ error: "Upload all four licence and NIC images before submitting." }, { status: 400 });
  }

  const { data: category, error: categoryError } = await supabase
    .from("vehicle_categories")
    .select("id")
    .eq("id", parsed.data.vehicle_category_id)
    .eq("is_active", true)
    .maybeSingle();
  if (categoryError) {
    console.error("[driver-application:submit]", categoryError.message);
    return NextResponse.json({ error: "Could not verify this vehicle type." }, { status: 500 });
  }
  if (!category) {
    return NextResponse.json({ error: "Choose an available vehicle type." }, { status: 400 });
  }

  let reference = "";
  let updateError: { message: string } | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    reference = `CGD-${randomBytes(5).toString("hex").toUpperCase()}`;
    const { data: updated, error } = await supabase
      .from("driver_applications")
      .update({
        full_name: parsed.data.full_name,
        phone: parsed.data.phone,
        whatsapp_number: parsed.data.whatsapp_number,
        home_area: parsed.data.home_area,
        vehicle_category_id: parsed.data.vehicle_category_id,
        vehicle_seat_capacity: parsed.data.vehicle_seat_capacity,
        vehicle_registration_number: parsed.data.vehicle_registration_number,
        vehicle_make_model: parsed.data.vehicle_make_model,
        airport_pickup: parsed.data.airport_pickup,
        airport_drop: parsed.data.airport_drop,
        preferred_service_areas: parsed.data.preferred_service_areas,
        available_days: parsed.data.available_days,
        reference,
        status: "pending_review",
        submitted_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("status", "draft")
      .select("reference")
      .maybeSingle();
    updateError = error;
    if (!error && updated?.reference) break;
    if (!error) {
      const { data: completed } = await supabase
        .from("driver_applications")
        .select("reference, status")
        .eq("id", id)
        .eq("access_token_hash", submittedHash)
        .maybeSingle();
      if (completed?.reference && completed.status !== "draft") {
        return NextResponse.json({ reference: completed.reference, accessCode });
      }
      updateError = { message: "Application was not updated." };
      break;
    }
    if (!error.message.toLowerCase().includes("duplicate key")) break;
  }

  if (updateError) {
    console.error("[driver-application:submit]", updateError.message);
    return NextResponse.json({ error: "Could not submit your application. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ reference, accessCode });
}
