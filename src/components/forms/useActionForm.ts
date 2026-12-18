"use client";

import { startTransition, useActionState } from "react";
import type { FormEvent } from "react";
import type { ActionState } from "@/lib/action-state";

type Action<T> = (prev: ActionState<T>, formData: FormData) => Promise<ActionState<T>>;

// Calls the server action manually so uncontrolled inputs are NOT reset by React 19
// after a failed submission (the form keeps what the user typed).
export function useActionForm<T = Record<string, unknown>>(action: Action<T>) {
  const initial: ActionState<T> = { ok: false };
  const [state, formAction, pending] = useActionState(action, initial);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Include the clicked submit button (name/value) so one form can offer several actions.
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(e.currentTarget, submitter instanceof HTMLElement ? submitter : undefined);
    startTransition(() => formAction(fd));
  };
  return { state, pending, onSubmit };
}
