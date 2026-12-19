import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { hashAccessCode, isDriverApplicationBackendConfigured } from "@/lib/driver-application-security";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST() {
  if (!isDriverApplicationBackendConfigured()) {
    return NextResponse.json({ error: "Applications are temporarily unavailable. Please try again later." }, { status: 503 });
  }
  const supabase = createAdminClient();
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: expiredDrafts, error: cleanupQueryError } = await supabase
    .from("driver_applications")
    .select("id, files")
    .eq("status", "draft")
    .lt("created_at", cutoff)
    .limit(100);
  if (cleanupQueryError) {
    console.error("[driver-application:cleanup]", cleanupQueryError.message);
  } else {
    for (const draft of expiredDrafts ?? []) {
      const files = (draft.files ?? {}) as Record<string, { path: string }>;
      const paths = Object.values(files).map((file) => file.path).filter(Boolean);
      if (paths.length) {
        const { error: removeError } = await supabase.storage.from("driver-application-files").remove(paths);
        if (removeError) {
          console.error("[driver-application:cleanup]", removeError.message);
          continue;
        }
      }
      const { error: deleteError } = await supabase.from("driver_applications").delete().eq("id", draft.id).eq("status", "draft");
      if (deleteError) console.error("[driver-application:cleanup]", deleteError.message);
    }
  }

  const accessCode = randomBytes(32).toString("base64url");
  const { data, error } = await supabase
    .from("driver_applications")
    .insert({ access_token_hash: hashAccessCode(accessCode) })
    .select("id")
    .single();

  if (error || !data) {
    console.error("[driver-application:initiate]", error?.message ?? "Missing draft response");
    return NextResponse.json({ error: "Could not start your application. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ id: data.id, accessCode });
}
