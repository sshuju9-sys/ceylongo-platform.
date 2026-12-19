import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isApplicationFileSlot } from "@/lib/driver-applications";
import { isDriverApplicationBackendConfigured } from "@/lib/driver-application-security";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; slot: string }> },
) {
  await requireAdmin("/admin/driver-applications");
  if (!isDriverApplicationBackendConfigured()) {
    return NextResponse.json({ error: "Private file service is unavailable." }, { status: 503 });
  }
  const { id, slot } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
    !isApplicationFileSlot(slot)
  ) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const sessionClient = await createClient();
  const { data: application, error } = await sessionClient
    .from("driver_applications")
    .select("files")
    .eq("id", id)
    .maybeSingle();
  const file = application?.files?.[slot] as { path?: string } | undefined;
  if (error || !file?.path || !file.path.startsWith(`${id}/${slot}.`)) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const supabase = createAdminClient();
  const { data, error: signedUrlError } = await supabase.storage
    .from("driver-application-files")
    .createSignedUrl(file.path, 60);
  if (signedUrlError || !data?.signedUrl) {
    console.error("[driver-application:file-link]", signedUrlError?.message ?? "Missing signed URL");
    return NextResponse.json({ error: "Could not open this file." }, { status: 500 });
  }

  return NextResponse.redirect(data.signedUrl, {
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });
}
