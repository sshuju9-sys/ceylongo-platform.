"use client";

import { login, register, requestPasswordReset, updatePassword } from "@/app/actions/auth";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useActionForm } from "./useActionForm";

export function LoginForm({ next }: { next: string }) {
  const { state, pending, onSubmit } = useActionForm(login);
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit} className="form-stack" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field label="Email" name="email" errors={fe.email}>
        <input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" name="password" errors={fe.password}>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <SubmitButton pending={pending} pendingText="Signing in…">
        Log in
      </SubmitButton>
    </form>
  );
}

export function RegisterForm({ next }: { next: string }) {
  const { state, pending, onSubmit } = useActionForm(register);
  const fe = state.fieldErrors ?? {};
  if (state.ok) return <Alert tone="success">{state.message}</Alert>;
  return (
    <form onSubmit={onSubmit} className="form-stack" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field label="Full name" name="full_name" errors={fe.full_name}>
        <input id="full_name" name="full_name" autoComplete="name" required />
      </Field>
      <Field label="Phone" name="phone" errors={fe.phone} hint="Used by drivers to reach you, e.g. +94 77 123 4567">
        <input id="phone" name="phone" type="tel" autoComplete="tel" required />
      </Field>
      <Field label="Email" name="email" errors={fe.email}>
        <input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" name="password" errors={fe.password} hint="At least 8 characters with a letter and a number">
        <input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Confirm password" name="confirm_password" errors={fe.confirm_password}>
        <input id="confirm_password" name="confirm_password" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton pending={pending} pendingText="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const { state, pending, onSubmit } = useActionForm(requestPasswordReset);
  const fe = state.fieldErrors ?? {};
  if (state.ok) return <Alert tone="success">{state.message}</Alert>;
  return (
    <form onSubmit={onSubmit} className="form-stack" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field label="Email" name="email" errors={fe.email}>
        <input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <SubmitButton pending={pending} pendingText="Sending…">
        Send reset link
      </SubmitButton>
    </form>
  );
}

export function NewPasswordForm({ redirectAfter = false }: { redirectAfter?: boolean }) {
  const { state, pending, onSubmit } = useActionForm(updatePassword);
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit} className="form-stack" noValidate>
      {redirectAfter && <input type="hidden" name="redirect" value="1" />}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <Field label="New password" name="password" errors={fe.password} hint="At least 8 characters with a letter and a number">
        <input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>
      <Field label="Confirm new password" name="confirm_password" errors={fe.confirm_password}>
        <input id="confirm_password" name="confirm_password" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton pending={pending} pendingText="Saving…">
        Update password
      </SubmitButton>
    </form>
  );
}
