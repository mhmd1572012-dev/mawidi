"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatDuration, formatMinutes, formatPrice, parseISODate, toArabicDigits, WEEKDAYS_AR } from "@/lib/format";
import type { Service } from "@/lib/repo";
import type { Slot } from "@/lib/slots";
import { bookAction, getSlotsAction } from "./actions";

type Step = "services" | "time" | "details";

export function BookingFlow({
  slug,
  shopName,
  services,
  days,
}: {
  slug: string;
  shopName: string;
  services: Service[];
  days: { date: string; open: boolean }[];
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("services");
  const [picked, setPicked] = useState<number[]>([]);
  const [date, setDate] = useState<string>(days.find((d) => d.open)?.date ?? days[0]?.date);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadingSlots, startLoading] = useTransition();
  const [submitting, startSubmit] = useTransition();

  const chosen = useMemo(() => services.filter((s) => picked.includes(s.id)), [services, picked]);
  const total = chosen.reduce((sum, s) => sum + s.price, 0);
  const duration = chosen.reduce((sum, s) => sum + s.duration_min, 0);

  useEffect(() => {
    if (step !== "time" || !date || picked.length === 0) return;
    startLoading(async () => {
      const result = await getSlotsAction(slug, date, picked);
      setSlots(result);
      setStart((prev) => (result.some((s) => s.start === prev && s.available) ? prev : null));
    });
  }, [step, date, picked, slug]);

  function toggle(id: number) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (start === null) return;
    setError(null);
    startSubmit(async () => {
      const res = await bookAction({ slug, serviceIds: picked, date, start, name, phone, email });
      if (res.code) {
        router.push(`/${slug}/b/${res.code}`);
      } else {
        setError(res.error);
        if (res.error?.includes("حُجز")) {
          setStep("time");
          setSlots(await getSlotsAction(slug, date, picked));
          setStart(null);
        }
      }
    });
  }

  const backButton = (to: Step, label: string) => (
    <button
      type="button"
      onClick={() => setStep(to)}
      aria-label={label}
      className="size-11 shrink-0 rounded-full bg-white border border-line grid place-items-center"
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
    </button>
  );

  return (
    <div className="flex flex-col min-h-[70vh] pb-32">
      {step === "services" && (
        <section className="px-5 pt-5 flex flex-col gap-3.5">
          <div className="flex justify-between items-baseline">
            <h2 className="text-lg font-bold">اختر الخدمة</h2>
            <span className="text-sm text-muted">يمكنك اختيار أكثر من خدمة</span>
          </div>
          {services.length === 0 && <p className="text-muted">لا توجد خدمات متاحة حالياً.</p>}
          {services.map((s) => {
            const on = picked.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggle(s.id)}
                aria-pressed={on}
                className={`w-full min-h-[72px] text-right flex items-center gap-3.5 px-4 py-3.5 rounded-2xl bg-white border-2 ${on ? "border-brand" : "border-line"}`}
              >
                <span className={`size-6 shrink-0 rounded-full grid place-items-center ${on ? "bg-brand" : "border-2 border-[#C9C5BC]"}`}>
                  {on && (
                    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
                  )}
                </span>
                <span className="flex-1 flex flex-col">
                  <span className="font-semibold">{s.name}</span>
                  <span className="text-sm text-muted">{formatDuration(s.duration_min)}</span>
                </span>
                <span className="font-bold whitespace-nowrap">{formatPrice(s.price)}</span>
              </button>
            );
          })}
        </section>
      )}

      {step === "time" && (
        <section className="px-5 pt-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            {backButton("services", "رجوع إلى الخدمات")}
            <h2 className="text-xl font-bold">اختر اليوم والوقت</h2>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-5 px-5">
            {days.map((d, i) => {
              const dt = parseISODate(d.date);
              const on = d.date === date;
              return (
                <button
                  key={d.date}
                  type="button"
                  disabled={!d.open}
                  onClick={() => setDate(d.date)}
                  aria-pressed={on}
                  className={`shrink-0 w-16 h-[72px] rounded-2xl flex flex-col items-center justify-center gap-0.5 ${
                    on ? "bg-brand text-white" : d.open ? "bg-white border border-line" : "bg-[#ECEAE4] text-[#8A8F94]"
                  }`}
                >
                  <span className="text-xs">{i === 0 ? "اليوم" : WEEKDAYS_AR[dt.getUTCDay()].replace("ال", "")}</span>
                  <span className="text-lg font-bold">{toArabicDigits(dt.getUTCDate())}</span>
                  {!d.open && <span className="text-[10px]">مغلق</span>}
                </button>
              );
            })}
          </div>

          <div className="flex justify-between items-baseline">
            <h3 className="font-bold">الأوقات المتاحة</h3>
            <span className="text-sm text-muted">{formatDuration(duration)}</span>
          </div>
          {loadingSlots || slots === null ? (
            <p className="text-muted text-sm">جارٍ تحميل الأوقات…</p>
          ) : slots.filter((s) => s.available).length === 0 ? (
            <p className="rounded-2xl bg-white border border-line p-4 text-sm text-muted">
              لا توجد أوقات متاحة في هذا اليوم. جرّب يوماً آخر.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              {slots.map((s) => {
                const on = s.start === start;
                return (
                  <button
                    key={s.start}
                    type="button"
                    disabled={!s.available}
                    onClick={() => setStart(s.start)}
                    aria-pressed={on}
                    className={`h-12 rounded-xl text-[15px] font-semibold ${
                      !s.available
                        ? "bg-[#ECEAE4] text-[#8A8F94] line-through"
                        : on
                          ? "bg-brand text-white"
                          : "bg-white border-[1.5px] border-[#C9C5BC]"
                    }`}
                  >
                    {formatMinutes(s.start)}
                  </button>
                );
              })}
            </div>
          )}
          {error && <p role="alert" className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">{error}</p>}
        </section>
      )}

      {step === "details" && start !== null && (
        <form id="details" onSubmit={submit} className="px-5 pt-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            {backButton("time", "رجوع إلى الأوقات")}
            <h2 className="text-xl font-bold">بياناتك</h2>
          </div>
          <div className="rounded-2xl bg-white border border-line p-4 flex flex-col gap-1 text-sm">
            <span className="font-semibold">{chosen.map((s) => s.name).join("، ")}</span>
            <span className="text-muted">
              {shopName} · {WEEKDAYS_AR[parseISODate(date).getUTCDay()]} {toArabicDigits(parseISODate(date).getUTCDate())} · الساعة {formatMinutes(start)}
            </span>
          </div>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">الاسم</span>
            <input
              required
              minLength={2}
              maxLength={60}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-13 rounded-2xl bg-white border-[1.5px] border-[#C9C5BC] px-4 text-base outline-none focus:border-brand"
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">رقم الجوال</span>
            <input
              required
              type="tel"
              dir="ltr"
              inputMode="tel"
              autoComplete="tel"
              placeholder="05XXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="h-13 rounded-2xl bg-white border-[1.5px] border-[#C9C5BC] px-4 text-base text-right outline-none focus:border-brand"
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold">البريد الإلكتروني</span>
            <input
              required
              type="email"
              dir="ltr"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="name@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-13 rounded-2xl bg-white border-[1.5px] border-[#C9C5BC] px-4 text-base text-right outline-none focus:border-brand"
            />
            <span className="text-xs text-muted">سيصلك تأكيد الحجز وتذكير قبل الموعد على بريدك.</span>
          </label>
          {error && <p role="alert" className="rounded-xl bg-amber-soft text-[#7A4113] p-3 text-sm">{error}</p>}
        </form>
      )}

      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-line">
        <div className="mx-auto max-w-md px-5 pt-4 pb-7 flex items-center gap-3.5">
          <div className="flex flex-col shrink-0">
            <span className="text-xs text-muted">
              {picked.length === 0 ? "لم تختر خدمة" : `المجموع (${toArabicDigits(picked.length)})`}
            </span>
            <span className="text-lg font-bold">{formatPrice(total)}</span>
          </div>
          {step === "services" && (
            <button
              type="button"
              disabled={picked.length === 0}
              onClick={() => setStep("time")}
              className="flex-1 h-13 rounded-2xl bg-brand text-white font-semibold disabled:opacity-40"
            >
              التالي: اختر الوقت
            </button>
          )}
          {step === "time" && (
            <button
              type="button"
              disabled={start === null}
              onClick={() => { setError(null); setStep("details"); }}
              className="flex-1 h-13 rounded-2xl bg-brand text-white font-semibold disabled:opacity-40"
            >
              {start === null ? "اختر وقتاً" : `التالي · ${formatMinutes(start)}`}
            </button>
          )}
          {step === "details" && (
            <button
              type="submit"
              form="details"
              disabled={submitting}
              className="flex-1 h-13 rounded-2xl bg-brand text-white font-semibold disabled:opacity-60"
            >
              {submitting ? "جارٍ الحجز…" : "تأكيد الحجز"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
