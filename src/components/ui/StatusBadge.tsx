import { statusMeta } from "@/lib/booking";
import type { BookingStatus } from "@/lib/types";

export function StatusBadge({ status }: { status: BookingStatus }) {
  const meta = statusMeta[status];
  return <span className={`badge badge-${meta.tone}`}>{meta.label}</span>;
}
