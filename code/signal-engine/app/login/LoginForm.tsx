"use client";

import { useActionState } from "react";
import { login } from "@/lib/auth-actions";
import { Spinner } from "@/components/Spinner";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="card flex flex-col gap-4 p-6">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <input id="password" name="password" type="password" required autoFocus autoComplete="current-password" className="input mt-1.5" />
      </div>
      <button type="submit" disabled={pending} className="btn-primary">
        {pending && <Spinner />}
        Sign in
      </button>
      <p role="alert" className="min-h-5 text-sm text-danger">
        {state?.error}
      </p>
    </form>
  );
}
