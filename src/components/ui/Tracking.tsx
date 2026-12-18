import { statusMeta, trackingStepIndex, trackingSteps } from "@/lib/booking";
import type { BookingStatus } from "@/lib/types";

export function Tracking({
  status,
  cancelledReason,
  lang = "en",
}: {
  status: BookingStatus;
  cancelledReason?: string | null;
  lang?: "en" | "ta";
}) {
  if (status === "cancelled" || status === "rejected") {
    return (
      <div className="alert alert-error" role="status">
        <strong>{lang === "ta" ? statusMeta[status].labelTa : statusMeta[status].label}.</strong>
        {cancelledReason
          ? ` ${cancelledReason}`
          : status === "rejected"
            ? lang === "ta"
              ? " இந்த முன்பதிவை ஏற்க முடியவில்லை."
              : " This booking could not be accepted."
            : ""}
      </div>
    );
  }
  const current = trackingStepIndex(status);
  return (
    <ol className="track" aria-label="Booking progress">
      {trackingSteps.map((s, i) => (
        <li key={s} className={i < current ? "done" : i === current ? "current" : ""} aria-current={i === current ? "step" : undefined}>
          <span className="track-dot" aria-hidden="true">
            {i < current ? "✓" : i + 1}
          </span>
          <span className="track-label">{lang === "ta" ? statusMeta[s].labelTa : statusMeta[s].label}</span>
        </li>
      ))}
    </ol>
  );
}
