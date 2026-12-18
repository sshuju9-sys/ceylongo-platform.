// Database functions raise errors prefixed with "CG: " when the message is safe to
// show to users. Everything else is logged server-side and replaced by a generic text.
export function friendlyDbError(err: { message: string } | null | undefined, fallback: string): string {
  if (!err) return fallback;
  if (err.message.startsWith("CG: ")) return err.message.slice(4);
  console.error("[db]", err.message);
  return fallback;
}

export const NOT_CONFIGURED = "The service is not configured yet. Please try again later.";

export function formString(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}
