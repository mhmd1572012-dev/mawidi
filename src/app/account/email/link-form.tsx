"use client";

import { startTransition, useActionState } from "react";
import type { FormState } from "@/app/login/actions";
import { requestLinkCodeAction } from "../actions";

export function LinkEmailForm({ current }: { current: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(requestLinkCodeAction, { error: null });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-4">
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{current ? "البريد الجديد" : "بريدك الإلكتروني"}</span>
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          required
          placeholder="name@gmail.com"
          className="h-14 rounded-2xl bg-white border-2 border-[#C9C5BC] focus:border-brand outline-none px-4 text-[17px] text-right"
        />
      </label>
      {state.error && <p role="alert" className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">{state.error}</p>}
      <button type="submit" disabled={pending} className="h-14 rounded-2xl bg-brand text-white font-semibold disabled:opacity-60">
        {pending ? "جارٍ الإرسال…" : "أرسل رمز التحقق"}
      </button>
    </form>
  );
}
