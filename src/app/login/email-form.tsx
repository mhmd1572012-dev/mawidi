"use client";

import { startTransition, useActionState } from "react";
import { requestCodeAction, type FormState } from "./actions";

export function EmailForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestCodeAction, { error: null });
  return (
    <form
      onSubmit={(e) => {
        // Submit without React's automatic form reset, so typed values survive a validation error.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex-1 px-6 py-7 flex flex-col gap-4">
      <h2 className="text-xl font-bold">ادخل ببريدك الإلكتروني</h2>
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">البريد الإلكتروني</span>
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
      <p className="text-sm text-muted leading-relaxed">سنرسل لك رمز دخول على بريدك. لا تحتاج كلمة مرور، وإذا نسيت أي شيء يكفي أن تدخل بريدك من جديد.</p>
      {state.error && <p role="alert" className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">{state.error}</p>}
      <div className="flex-1" />
      <button type="submit" disabled={pending} className="h-14 rounded-2xl bg-brand text-white text-base font-semibold disabled:opacity-60">
        {pending ? "جارٍ الإرسال…" : "أرسل رمز التحقق"}
      </button>
      <p className="text-xs text-muted text-center">بالمتابعة أنت توافق على الشروط وسياسة الخصوصية</p>
    </form>
  );
}
