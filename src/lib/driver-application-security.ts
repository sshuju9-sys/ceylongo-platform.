import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

export function hashAccessCode(accessCode: string): string {
  return createHash("sha256").update(accessCode).digest("hex");
}

export function matchesAccessCode(storedHash: string, accessCode: string): boolean {
  const submittedHash = Buffer.from(hashAccessCode(accessCode), "hex");
  const expectedHash = Buffer.from(storedHash, "hex");
  return submittedHash.length === expectedHash.length && timingSafeEqual(submittedHash, expectedHash);
}

export function isDriverApplicationBackendConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
