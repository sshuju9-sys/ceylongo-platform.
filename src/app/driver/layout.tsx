import type { ReactNode } from "react";
import { requireDriver } from "@/lib/auth";

export default async function DriverLayout({ children }: { children: ReactNode }) {
  await requireDriver("/driver");
  return children;
}
