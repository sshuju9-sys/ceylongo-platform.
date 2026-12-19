"use client";

import { reviewDriverApplication } from "@/app/actions/driver-applications";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useActionForm } from "./useActionForm";
import type { DriverApplicationStatus } from "@/lib/driver-applications";

export function DriverApplicationReviewForm({
  applicationId,
  status,
  rejectionReason,
}: {
  applicationId: string;
  status: DriverApplicationStatus;
  rejectionReason: string | null;
}) {
  const { state, pending, onSubmit } = useActionForm(reviewDriverApplication);
  return (
    <form onSubmit={onSubmit} className="form-stack">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <input type="hidden" name="application_id" value={applicationId} />
      <div className="grid-2">
        <div className="field">
          <label htmlFor="application-status">Verification status</label>
          <select id="application-status" name="status" defaultValue={status}>
            <option value="pending_review">Pending Review</option>
            <option value="under_verification">Under Verification</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="rejection-reason">Rejection reason (required when rejecting)</label>
          <textarea
            id="rejection-reason"
            name="rejection_reason"
            defaultValue={rejectionReason ?? ""}
            maxLength={1000}
            rows={3}
            placeholder="Explain what needs attention"
          />
          {state.fieldErrors?.rejection_reason?.[0] && (
            <p className="field-error" role="alert">{state.fieldErrors.rejection_reason[0]}</p>
          )}
        </div>
      </div>
      <p className="muted-text">
        Approving activates or reuses the partner driver and vehicle record. Review documents before approval.
      </p>
      <SubmitButton pending={pending} pendingText="Saving…" className="btn btn-teal">
        Save application status
      </SubmitButton>
    </form>
  );
}
