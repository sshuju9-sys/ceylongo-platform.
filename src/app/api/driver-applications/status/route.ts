import { NextResponse } from "next/server";
import { applicationStatuses } from "@/lib/driver-applications";
import { hashAccessCode, isDriverApplicationBackendConfigured } from "@/lib/driver-application-security";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isDriverApplicationBackendConfigured()) {
    return NextResponse.json({ error: "Status checking is temporarily unavailable. Please try again later." }, { status: 503 });
  }
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Enter your reference and access code." }, { status: 400 });
  }
  const data = body as Record<string, unknown>;
  const reference = typeof data.reference === "string" ? data.reference.trim().toUpperCase() : "";
  const accessCode = typeof data.accessCode === "string" ? data.accessCode : "";
  if (!/^CGD-[A-F0-9]{10}$/.test(reference) || accessCode.length < 40 || accessCode.length > 100) {
    return NextResponse.json({ error: "Enter a valid reference and access code." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: application, error } = await supabase
    .from("driver_applications")
    .select("status, rejection_reason, submitted_at")
    .eq("reference", reference)
    .eq("access_token_hash", hashAccessCode(accessCode))
    .in("status", applicationStatuses)
    .maybeSingle();
  if (error) {
    console.error("[driver-application:status]", error.message);
    return NextResponse.json({ error: "Could not check your application right now." }, { status: 500 });
  }
  if (!application) {
    return NextResponse.json({ error: "We could not find an application with those details." }, { status: 404 });
  }

  return NextResponse.json({
    status: application.status,
    rejectionReason: application.status === "rejected" ? application.rejection_reason : null,
    submittedAt: application.submitted_at,
  });
}
