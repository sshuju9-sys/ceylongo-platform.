import type { ReactNode } from "react";

export function Field({
  label,
  name,
  errors,
  hint,
  className = "",
  children,
}: {
  label: string;
  name: string;
  errors?: string[];
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  const hasError = !!errors && errors.length > 0;
  return (
    <div className={`field ${hasError ? "has-error" : ""} ${className}`.trim()}>
      <label htmlFor={name}>{label}</label>
      {children}
      {hint && !hasError && <p className="field-hint">{hint}</p>}
      {hasError && (
        <p className="field-error" id={`${name}-error`} role="alert">
          {errors[0]}
        </p>
      )}
    </div>
  );
}
