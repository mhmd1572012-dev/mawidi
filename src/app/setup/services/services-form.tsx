"use client";

import { startTransition, useActionState, useState } from "react";
import { WEEK_ORDER } from "@/lib/catalog";
import { formatDuration, formatMinutes, WEEKDAYS_AR } from "@/lib/format";
import { saveServicesAction, type SetupState } from "../actions";

export type Row = { name: string; duration_min: number; price: number; picked: boolean };
type Custom = { name: string; price: number; duration_min: number };

const TIMES = Array.from({ length: 49 }, (_, i) => i * 30).filter((m) => m >= 5 * 60); // 5:00 → 24:00
const DURATIONS = [15, 20, 30, 45, 60, 90, 120];

export function ServicesForm({
  rows,
  custom,
  hours,
}: {
  rows: Row[];
  custom: Custom[];
  hours: { openMin: number; closeMin: number; openDays: number[] };
}) {
  const [state, action, pending] = useActionState<SetupState, FormData>(saveServicesAction, { error: null });
  const [picked, setPicked] = useState(rows.map((r) => r.picked));
  const [days, setDays] = useState<number[]>(hours.openDays);
  const [customCount, setCustomCount] = useState(Math.max(custom.length, rows.length <= 1 ? 1 : 0));

  const closedNames = WEEK_ORDER.filter((d) => !days.includes(d)).map((d) => WEEKDAYS_AR[d]);

  return (
    <form
      onSubmit={(e) => {
        // Submit without React's automatic form reset, so typed values survive a validation error.
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2.5">
        <legend className="text-base font-bold mb-2.5">الخدمات</legend>
        {rows.length > 0 && (
          <div className="rounded-2xl bg-white border border-line divide-y divide-[#ECEAE4]">
            {rows.map((r, i) => (
              <div key={r.name} className="flex items-center gap-3 px-3.5 py-2.5 min-h-15">
                <label className="flex-1 flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    name={`picked_${i}`}
                    checked={picked[i]}
                    onChange={(e) => setPicked((p) => p.map((v, j) => (j === i ? e.target.checked : v)))}
                    className="size-6 accent-brand"
                  />
                  <span className="flex flex-col">
                    <span className="font-semibold">{r.name}</span>
                    <span className="text-xs text-muted">{formatDuration(r.duration_min)}</span>
                  </span>
                </label>
                <label className="flex items-center gap-1.5 text-sm">
                  <span className="sr-only">سعر {r.name}</span>
                  <input
                    type="number"
                    name={`price_${i}`}
                    min={0}
                    max={100000}
                    defaultValue={r.price}
                    disabled={!picked[i]}
                    className="w-20 h-10 rounded-xl bg-brand-soft disabled:bg-[#F3F1EC] disabled:text-muted text-center font-semibold outline-none focus:ring-2 focus:ring-brand"
                  />
                  <span className="text-muted">ر.س</span>
                </label>
              </div>
            ))}
          </div>
        )}

        {Array.from({ length: customCount }, (_, i) => (
          <div key={i} className="rounded-2xl bg-white border border-line p-3 flex flex-col gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-muted">اسم الخدمة</span>
              <input name={`custom_name_${i}`} defaultValue={custom[i]?.name} maxLength={60} className="h-11 rounded-xl border border-line px-3 outline-none focus:border-brand" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted">المدة</span>
                <select name={`custom_duration_${i}`} defaultValue={custom[i]?.duration_min ?? 30} className="h-11 rounded-xl border border-line px-2 bg-white">
                  {DURATIONS.map((d) => <option key={d} value={d}>{formatDuration(d)}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted">السعر (ر.س)</span>
                <input type="number" name={`custom_price_${i}`} min={0} defaultValue={custom[i]?.price ?? ""} className="h-11 rounded-xl border border-line px-3 outline-none focus:border-brand" />
              </label>
            </div>
          </div>
        ))}
        {customCount < 3 && (
          <button
            type="button"
            onClick={() => setCustomCount((c) => c + 1)}
            className="h-11 rounded-xl border-[1.5px] border-dashed border-[#C9C5BC] text-brand text-sm font-semibold"
          >
            + إضافة خدمة أخرى
          </button>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className="text-base font-bold mb-2.5">أوقات الدوام</legend>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">من</span>
            <select name="open" defaultValue={hours.openMin} className="h-12 rounded-xl border border-line px-2 bg-white">
              {TIMES.slice(0, -1).map((m) => <option key={m} value={m}>{formatMinutes(m)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">إلى</span>
            <select name="close" defaultValue={hours.closeMin} className="h-12 rounded-xl border border-line px-2 bg-white">
              {TIMES.slice(1).map((m) => <option key={m} value={m}>{m === 1440 ? "١٢:٠٠ منتصف الليل" : formatMinutes(m)}</option>)}
            </select>
          </label>
        </div>
        <span className="text-sm font-semibold mt-1">أيام العمل</span>
        <div className="grid grid-cols-7 gap-1.5">
          {WEEK_ORDER.map((d) => {
            const on = days.includes(d);
            return (
              <label
                key={d}
                className={`h-11 rounded-xl grid place-items-center text-xs font-semibold cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-brand ${
                  on ? "bg-brand text-white" : "bg-white border border-line text-muted"
                }`}
              >
                <input
                  type="checkbox"
                  name="day"
                  value={d}
                  checked={on}
                  onChange={() => setDays((p) => (on ? p.filter((x) => x !== d) : [...p, d]))}
                  className="sr-only"
                />
                <span aria-label={WEEKDAYS_AR[d]}>{WEEKDAYS_AR[d].replace("ال", "").slice(0, 3)}</span>
              </label>
            );
          })}
        </div>
        <span className="text-sm text-muted">{closedNames.length ? `إجازة: ${closedNames.join("، ")}` : "تعمل كل أيام الأسبوع"}</span>
      </fieldset>

      {state.error && <p role="alert" className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">{state.error}</p>}
      <button type="submit" disabled={pending} className="h-14 rounded-2xl bg-brand text-white font-semibold disabled:opacity-60">
        {pending ? "جارٍ الحفظ…" : "التالي: رابطك جاهز"}
      </button>
    </form>
  );
}
