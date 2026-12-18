import type { ReactNode } from "react";

export function SubmitButton({
  pending,
  children,
  pendingText = "Please wait…",
  className = "btn btn-coral",
}: {
  pending: boolean;
  children: ReactNode;
  pendingText?: string;
  className?: string;
}) {
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending && <span className="spinner" aria-hidden="true" />}
      {pending ? pendingText : children}
    </button>
  );
}
