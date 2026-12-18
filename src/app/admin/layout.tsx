import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth";

// Every /admin page requires an active admin profile, verified against the database
// on each request (not just a cookie or client-side flag).
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin("/admin");
  return children;
}
