"use client";

import { useActionState } from "react";
import { verifyCodeAction, type FormState } from "../actions";

export function CodeForm({
  length,
  verify = verifyCodeAction,
}: {
  length: number;
  verify?: (state: FormState, data: FormData) => Promise<FormState>;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(verify, { error: null });
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">رمز التحقق</span>
        <input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          maxLength={length}
          pattern={`[0-9٠-٩]{${length}}`}
          dir="ltr"
          autoFocus
          placeholder={"•".repeat(length)}
          className="h-16 rounded-2xl bg-white border-2 border-[#C9C5BC] focus:border-brand outline-none px-4 text-center text-[28px] font-bold tracking-[0.5em]"
        />
      </label>
      {state.error && <p role="alert" className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">{state.error}</p>}
      <button type="submit" disabled={pending} className="h-14 rounded-2xl bg-brand text-white font-semibold disabled:opacity-60">
        {pending ? "جارٍ التحقق…" : "تحقق ومتابعة"}
      </button>
    </form>
  );
}
