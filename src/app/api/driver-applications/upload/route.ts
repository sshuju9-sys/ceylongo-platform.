import { NextResponse } from "next/server";
import {
  isApplicationFileSlot,
  isValidFileSignature,
  sanitizeFileName,
  type ApplicationFileSlot,
} from "@/lib/driver-applications";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDriverApplicationBackendConfigured, matchesAccessCode } from "@/lib/driver-application-security";

export const runtime = "nodejs";

const maxFileSize = 3 * 1024 * 1024;
const bucket = "driver-application-files";
const allowedTypes = ["image/jpeg", "image/png", "application/pdf"];

export async function POST(request: Request) {
  if (!isDriverApplicationBackendConfigured()) {
    return NextResponse.json({ error: "Applications are temporarily unavailable. Please try again later." }, { status: 503 });
  }
  const form = await request.formData();
  const id = form.get("applicationId");
  const accessCode = form.get("accessCode");
  const slot = form.get("slot");
  const file = form.get("file");
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
    typeof accessCode !== "string" ||
    accessCode.length < 40 ||
    typeof slot !== "string" ||
    !isApplicationFileSlot(slot) ||
    !(file instanceof File)
  ) {
    return NextResponse.json({ error: "Invalid upload request." }, { status: 400 });
  }
  if (!file.size || file.size > maxFileSize || !allowedTypes.includes(file.type)) {
    return NextResponse.json({ error: "Choose a JPG, PNG or PDF file up to 3 MB." }, { status: 400 });
  }
  if (!slot.startsWith("license_") && !slot.startsWith("nic_") && file.type === "application/pdf") {
    return NextResponse.json({ error: "Photos must be JPG or PNG images." }, { status: 400 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isValidFileSignature(slot as ApplicationFileSlot, file.type, bytes)) {
    return NextResponse.json({ error: "The file content does not match the selected file type." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: draft, error: draftError } = await supabase
    .from("driver_applications")
    .select("id, status, access_token_hash, files, created_at")
    .eq("id", id)
    .maybeSingle();
  if (draftError) {
    console.error("[driver-application:upload]", draftError.message);
    return NextResponse.json({ error: "Could not verify this upload session." }, { status: 500 });
  }
  if (
    !draft ||
    draft.status !== "draft" ||
    Date.now() - new Date(draft.created_at).getTime() > 24 * 60 * 60 * 1000 ||
    !matchesAccessCode(draft.access_token_hash, accessCode)
  ) {
    return NextResponse.json({ error: "This application upload session is no longer available." }, { status: 403 });
  }

  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "pdf";
  const path = `${id}/${slot}.${extension}`;
  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: file.type,
    upsert: true,
  });
  if (uploadError) {
    console.error("[driver-application:upload]", uploadError.message);
    return NextResponse.json({ error: "Could not upload this file. Please try again." }, { status: 500 });
  }

  const files = (draft.files ?? {}) as Record<string, { path: string; name: string; contentType: string }>;
  const oldPath = files[slot]?.path;
  const updatedFiles = {
    ...files,
    [slot]: { path, name: sanitizeFileName(file.name), contentType: file.type },
  };
  const { error: updateError } = await supabase
    .from("driver_applications")
    .update({ files: updatedFiles })
    .eq("id", id)
    .eq("status", "draft");
  if (updateError) {
    const { error: removeError } = await supabase.storage.from(bucket).remove([path]);
    if (removeError) console.error("[driver-application:upload-cleanup]", removeError.message);
    console.error("[driver-application:upload]", updateError.message);
    return NextResponse.json({ error: "Could not save this upload. Please try again." }, { status: 500 });
  }
  if (oldPath && oldPath !== path) {
    const { error: removeError } = await supabase.storage.from(bucket).remove([oldPath]);
    if (removeError) console.error("[driver-application:upload-cleanup]", removeError.message);
  }

  return NextResponse.json({ ok: true });
}
