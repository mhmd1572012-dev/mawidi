"use client";

import { startTransition, useActionState, useState } from "react";
import { CATEGORIES } from "@/lib/catalog";
import { saveShopAction, type SetupState } from "./actions";

const inputCls =
  "h-13 rounded-2xl bg-white border-[1.5px] border-[#C9C5BC] focus:border-brand outline-none px-4 text-base";

export function ShopForm({ initial }: { initial: { name: string; category: string; district: string; slug: string } }) {
  const [state, action, pending] = useActionState<SetupState, FormData>(saveShopAction, { error: null });
  const [category, setCategory] = useState(initial.category);
  const [slug, setSlug] = useState(initial.slug);

  return (
    <form
      onSubmit={(e) => {
        // Submit without React's automatic form reset, so typed values survive a validation error.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex-1 flex flex-col gap-5">
      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">اسم المحل</span>
        <input name="name" required minLength={2} maxLength={60} defaultValue={initial.name} placeholder="مثال: صالون أحمد للحلاقة" className={inputCls} />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold mb-2">نوع النشاط</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <label
              key={c.id}
              className={`h-10 px-3.5 rounded-full text-sm font-semibold flex items-center cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-brand ${
                category === c.id ? "bg-brand text-white" : "bg-white border border-line"
              }`}
            >
              <input type="radio" name="category" value={c.id} checked={category === c.id} onChange={() => setCategory(c.id)} className="sr-only" />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">الحي أو العنوان</span>
        <input name="district" maxLength={80} defaultValue={initial.district} placeholder="مثال: حي النخيل" className={inputCls} />
      </label>

      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold">رابط الحجز الخاص بك</span>
        <span dir="ltr" className="h-13 rounded-2xl bg-white border-[1.5px] border-[#C9C5BC] focus-within:border-brand flex items-center overflow-hidden">
          <span className="px-3 h-full flex items-center text-[15px] text-muted bg-[#FBFAF7] border-r border-line">mawidi.app/</span>
          <input
            name="slug"
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            minLength={3}
            maxLength={30}
            placeholder="salon-ahmed"
            className="flex-1 min-w-0 h-full px-3 text-[15px] font-semibold outline-none"
          />
        </span>
        <span className="text-xs text-muted">أحرف إنجليزية صغيرة وأرقام وشرطة فقط. هذا الرابط تشاركه مع زبائنك.</span>
      </label>

      {state.error && <p role="alert" className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">{state.error}</p>}
      <div className="flex-1" />
      <button type="submit" disabled={pending} className="h-14 rounded-2xl bg-brand text-white font-semibold disabled:opacity-60">
        {pending ? "جارٍ الحفظ…" : "التالي: الخدمات"}
      </button>
    </form>
  );
}
