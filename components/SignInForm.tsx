"use client";

import { useActionState } from "react";
import { sendSignInLink, type SignInState } from "@/app/admin/actions";
import { Button } from "./Button";
import { TextField } from "./TextField";

/**
 * Email field and "Send sign-in link". It works without JavaScript too: the server action
 * validates and answers either way.
 */
export function SignInForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(sendSignInLink, { email: "" });

  return (
    <form action={action} noValidate className="flex max-w-[420px] flex-col gap-7">
      <TextField
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.email}
        error={state.error}
      />
      <Button type="submit" disabled={pending} className="self-start">
        Send sign-in link
      </Button>
      {state.message && (
        <p role="status" className="flex items-start gap-3 text-[15px] leading-[1.7] font-light">
          <span aria-hidden="true" className="mt-[11px] size-2 flex-none rounded-full bg-pink" />
          {state.message}
        </p>
      )}
    </form>
  );
}
