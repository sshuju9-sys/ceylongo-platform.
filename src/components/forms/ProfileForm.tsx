"use client";

import { updateProfile } from "@/app/actions/profile";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useActionForm } from "./useActionForm";

export function ProfileForm({ fullName, phone, email }: { fullName: string; phone: string; email: string }) {
  const { state, pending, onSubmit } = useActionForm(updateProfile);
  const fe = state.fieldErrors ?? {};
  return (
    <form onSubmit={onSubmit} className="form-stack" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && <Alert tone="success">{state.message}</Alert>}
      <Field label="Email" name="email" hint="Your login email cannot be changed here.">
        <input id="email" value={email} readOnly disabled />
      </Field>
      <Field label="Full name" name="full_name" errors={fe.full_name}>
        <input id="full_name" name="full_name" defaultValue={fullName} autoComplete="name" required />
      </Field>
      <Field label="Phone" name="phone" errors={fe.phone}>
        <input id="phone" name="phone" type="tel" defaultValue={phone} autoComplete="tel" required />
      </Field>
      <SubmitButton pending={pending} pendingText="Saving…">
        Save profile
      </SubmitButton>
    </form>
  );
}
