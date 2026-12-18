// Shared result shape for server actions. Lives outside "use server" files because
// those may only export async functions.
export interface ActionState<T = Record<string, unknown>> {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  data?: T;
}

export const initialActionState: ActionState = { ok: false };
