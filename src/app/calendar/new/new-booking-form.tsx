"use client";

import { useEffect, useState, useTransition } from "react";
import { formatDuration, formatMinutes, formatPrice } from "@/lib/format";
import type { Service } from "@/lib/repo";
import type { Slot } from "@/lib/slots";
import { addBookingAction, ownerSlotsAction } from "./actions";

const input = "h-12 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft";

export function NewBookingForm({
  services,
  initialDate,
  minDate,
  maxDate,
}: {
  services: Service[];
  initialDate: string;
  minDate: string;
  maxDate: string;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [date, setDate] = useState(initialDate);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();

  const chosen = services.filter((s) => picked.includes(s.id));
  const total = chosen.reduce((sum, s) => sum + s.price, 0);
  const duration = chosen.reduce((sum, s) => sum + s.duration_min, 0);

  useEffect(() => {
    if (picked.length === 0 || !date) return;
    let stale = false;
    startLoading(async () => {
      const next = await ownerSlotsAction(date, picked);
      if (stale) return;
      setSlots(next);
      setStart((s) => (next.some((x) => x.start === s && x.available) ? s : null));
    });
    return () => {
      stale = true;
    };
  }, [date, picked]);

  function toggle(id: number) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (picked.length === 0) return setError("اختر خدمة واحدة على الأقل.");
    if (start === null) return setError("اختر وقت الموعد.");
    startSaving(async () => {
      const res = await addBookingAction({ serviceIds: picked, date, start, name, phone, email, notify });
      if (res?.error) setError(res.error);
    });
  }

  const shown = picked.length > 0 ? slots : null;
  const free = shown?.filter((s) => s.available) ?? [];

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <section className="bg-white rounded-2xl p-4 flex flex-col gap-3">
        <h2 className="font-bold">الزبون</h2>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          الاسم
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={60} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          رقم الجوال
          <input
            className={input}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            dir="ltr"
            placeholder="05XXXXXXXX"
            autoComplete="off"
            required
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          البريد الإلكتروني (اختياري)
          <input
            className={input}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            inputMode="email"
            dir="ltr"
            placeholder="name@gmail.com"
            autoComplete="off"
          />
        </label>
      </section>

      <section className="bg-white rounded-2xl p-4 flex flex-col gap-2">
        <h2 className="font-bold mb-1">الخدمات</h2>
        {services.map((s) => {
          const on = picked.includes(s.id);
          return (
            <label
              key={s.id}
              className={`flex items-center gap-3 min-h-12 px-3 rounded-xl border cursor-pointer ${on ? "border-brand bg-brand-soft" : "border-line"}`}
            >
              <input type="checkbox" checked={on} onChange={() => toggle(s.id)} className="size-5 accent-[#0f5e59]" />
              <span className="flex-1 font-semibold">{s.name}</span>
              <span className="text-sm text-muted">{formatDuration(s.duration_min)} · {formatPrice(s.price)}</span>
            </label>
          );
        })}
        {chosen.length > 0 && (
          <p className="text-sm text-muted pt-1">
            المجموع {formatPrice(total)} · {formatDuration(duration)}
          </p>
        )}
      </section>

      <section className="bg-white rounded-2xl p-4 flex flex-col gap-3">
        <h2 className="font-bold">الموعد</h2>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          اليوم
          <input type="date" className={input} value={date} min={minDate} max={maxDate} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <div aria-live="polite">
          {picked.length === 0 ? (
            <p className="text-sm text-muted">اختر الخدمة أولاً لعرض الأوقات المتاحة.</p>
          ) : shown === null || loading ? (
            <p className="text-sm text-muted">جارٍ تحميل الأوقات…</p>
          ) : free.length === 0 ? (
            <p className="text-sm text-muted">لا توجد أوقات متاحة في هذا اليوم.</p>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {free.map((s) => (
                <button
                  key={s.start}
                  type="button"
                  aria-pressed={start === s.start}
                  onClick={() => setStart(s.start)}
                  className={`h-11 rounded-xl text-sm font-semibold border ${
                    start === s.start ? "bg-brand text-white border-brand" : "bg-white border-line"
                  }`}
                >
                  {formatMinutes(s.start)}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <label className="flex items-start gap-3 bg-white rounded-2xl p-4 cursor-pointer">
        <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="size-5 mt-0.5 accent-[#0f5e59]" />
        <span>
          <span className="font-semibold block">أرسل تأكيداً للزبون على بريده</span>
          <span className="text-sm text-muted">مع تذكير قبل الموعد بساعتين، إذا كتبت بريده.</span>
        </span>
      </label>

      {error && (
        <p role="alert" className="text-sm text-[#A1362B] bg-[#FBEAE7] rounded-xl px-3.5 py-2.5">
          {error}
        </p>
      )}

      <button type="submit" disabled={saving} className="h-14 rounded-2xl bg-brand text-white font-bold text-[16px] disabled:opacity-60">
        {saving ? "جارٍ الحفظ…" : "حفظ الموعد"}
      </button>
    </form>
  );
}
