"use client";

import { useState } from "react";
import { applicationStatusLabels, type DriverApplicationStatus } from "@/lib/driver-applications";

type StatusResult = {
  status: DriverApplicationStatus;
  rejectionReason: string | null;
  submittedAt: string | null;
};

export function DriverApplicationStatusForm({ reference = "" }: { reference?: string }) {
  const [result, setResult] = useState<StatusResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function checkStatus(formData: FormData) {
    setPending(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/driver-applications/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reference: formData.get("reference"),
          accessCode: formData.get("access_code"),
        }),
      });
      const body = await response.json() as StatusResult & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Could not check your application.");
      setResult(body);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not check your application.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="driver-status-card">
      <p className="muted-text">Enter the reference and private access code shown when you submitted your application. We only display the review status.</p>
      <form action={checkStatus} className="form-stack">
        <div className="field"><label htmlFor="status-reference">Application reference</label><input id="status-reference" name="reference" defaultValue={reference} placeholder="CGD-0123456789" required autoCapitalize="characters" /></div>
        <div className="field"><label htmlFor="status-access-code">Private access code</label><input id="status-access-code" name="access_code" required autoComplete="off" /></div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="btn btn-teal" type="submit" disabled={pending}>{pending ? "Checking…" : "Check status"}</button>
      </form>
      {result && (
        <div className="driver-status-result" role="status" aria-live="polite">
          <span className={`badge ${result.status === "approved" ? "badge-good" : result.status === "rejected" ? "badge-bad" : "badge-warn"}`}>
            {applicationStatusLabels[result.status]}
          </span>
          {result.submittedAt && <p className="muted-text">Submitted {new Date(result.submittedAt).toLocaleDateString("en-LK")}</p>}
          {result.rejectionReason && <p><strong>Review note:</strong> {result.rejectionReason}</p>}
        </div>
      )}
    </div>
  );
}
