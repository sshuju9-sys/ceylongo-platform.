import type { ReactNode } from "react";

export function SubmitButton({
  pending,
  children,
  pendingText = "Please wait…",
  className = "btn btn-coral",
  disabled = false,
}: {
  pending: boolean;
  children: ReactNode;
  pendingText?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending}>
      {pending && <span className="spinner" aria-hidden="true" />}
      {pending ? pendingText : children}
    </button>
  );
}
