import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { OwnerNav } from "@/components/owner-nav";
import { requireShop } from "@/lib/guard";
import { formatDateAr, formatPrice, nowInZone, parseISODate, toArabicDigits } from "@/lib/format";
import { AWAY_DAYS, getCustomers, REGULAR_VISITS, type CustomerFilter, type CustomerRow } from "@/lib/repo";
import { BASE_URL } from "@/lib/notify";

export const metadata = { title: "الزبائن – موعدي" };

const FILTERS: { key: CustomerFilter; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "regular", label: "دائمون" },
  { key: "away", label: "غابوا" },
];

export default function CustomersPage({ searchParams }: PageProps<"/customers">) {
  return (
    <>
      <main className="mx-auto w-full max-w-md min-h-screen px-5 pt-5 pb-28 flex flex-col gap-4">
        <Suspense fallback={<p className="text-muted p-4">جارٍ التحميل…</p>}>
          <Customers searchParams={searchParams} />
        </Suspense>
      </main>
      <OwnerNav active="customers" />
    </>
  );
}

function daysBetween(a: string, b: string): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);
}

function waLink(phone: string, text?: string): string {
  return `https://wa.me/${phone}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

async function Customers({ searchParams }: { searchParams: PageProps<"/customers">["searchParams"] }) {
  const { shop } = await requireShop();
  const sp = await searchParams;
  await io();
  const filter: CustomerFilter = FILTERS.some((f) => f.key === sp.f) ? (sp.f as CustomerFilter) : "all";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 40) : "";
  const today = nowInZone(shop.timezone).date;
  const [rows, away] = await Promise.all([
    getCustomers(shop, filter, q),
    filter === "all" && !q ? getCustomers(shop, "away", "") : [],
  ]);
  const bookLink = `${BASE_URL}/${shop.slug}`;

  const href = (f: CustomerFilter) => {
    const p = new URLSearchParams();
    if (f !== "all") p.set("f", f);
    if (q) p.set("q", q);
    const s = p.toString();
    return s ? `/customers?${s}` : "/customers";
  };

  return (
    <>
      <div className="px-1">
        <p className="text-sm text-muted">{shop.name}</p>
        <h1 className="text-[22px] font-bold">الزبائن</h1>
      </div>

      <form action="/customers" role="search" className="flex gap-2">
        {filter !== "all" && <input type="hidden" name="f" value={filter} />}
        <input
          type="search"
          name="q"
          defaultValue={q}
          aria-label="ابحث بالاسم أو الجوال"
          placeholder="ابحث بالاسم أو الجوال"
          className="h-12 flex-1 min-w-0 rounded-xl border border-line bg-white px-3.5 outline-none focus:border-brand focus:ring-2 focus:ring-brand-soft"
        />
        <button type="submit" className="h-12 px-4 rounded-xl bg-brand text-white font-semibold">بحث</button>
      </form>

      <nav aria-label="تصفية الزبائن" className="flex gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={href(f.key)}
            aria-current={f.key === filter ? "page" : undefined}
            className={`h-10 px-4 rounded-full text-sm font-semibold grid place-items-center ${
              f.key === filter ? "bg-ink text-white" : "bg-white text-ink border border-line"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {away.length > 0 && (
        <div className="rounded-2xl bg-amber-soft p-4 flex items-center gap-3">
          <div className="flex-1">
            <p className="font-bold text-[#7A4113]">{toArabicDigits(away.length)} زبائن غابوا أكثر من {toArabicDigits(AWAY_DAYS)} يوماً</p>
            <p className="text-sm text-[#7A4113]/80">أرسل لهم رسالة ترحيب برابط الحجز.</p>
          </div>
          <Link href={href("away")} className="h-10 px-3 rounded-xl bg-white text-sm font-semibold grid place-items-center">عرضهم</Link>
        </div>
      )}

      <p className="text-sm text-muted px-1">عدد الزبائن: {toArabicDigits(rows.length)}</p>

      {rows.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 text-center text-muted">
          {q ? "لا يوجد زبون بهذا الاسم أو الرقم." : filter === "all" ? "لا يوجد زبائن بعد. شارك رابط الحجز لتبدأ." : "لا يوجد زبائن في هذا التصنيف."}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {rows.map((c) => (
            <CustomerCard key={c.id} c={c} today={today} shopName={shop.name} bookLink={bookLink} />
          ))}
        </ul>
      )}
    </>
  );
}

function CustomerCard({ c, today, shopName, bookLink }: { c: CustomerRow; today: string; shopName: string; bookLink: string }) {
  const regular = c.visits >= REGULAR_VISITS;
  const gone = c.last_visit ? daysBetween(c.last_visit, today) : null;
  const isAway = !c.next_visit && gone !== null && gone > AWAY_DAYS;
  const local = c.phone.startsWith("966") ? `0${c.phone.slice(3)}` : c.phone;
  const message = isAway
    ? `هلا ${c.name}، اشتقنا لك في ${shopName}! احجز موعدك القادم من هنا: ${bookLink}`
    : undefined;

  return (
    <li className="bg-white rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <div className="size-11 shrink-0 rounded-full bg-brand-soft text-brand font-bold grid place-items-center">{c.name.slice(0, 1)}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold truncate">{c.name}</span>
            {regular && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-soft text-brand">دائم</span>}
            {isAway && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-soft text-[#7A4113]">غاب</span>}
          </div>
          <p className="text-sm text-muted" dir="ltr" style={{ textAlign: "right" }}>{toArabicDigits(local)}</p>
        </div>
        <a
          href={waLink(c.phone, message)}
          target="_blank"
          rel="noopener noreferrer"
          className="h-10 px-3 rounded-xl bg-wa text-wa-ink text-sm font-semibold grid place-items-center"
        >
          {isAway ? "رسالة ترحيب" : "واتساب"}
        </a>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <Fact label="الزيارات" value={toArabicDigits(c.visits)} />
        <Fact label="آخر زيارة" value={gone === null ? "—" : gone === 0 ? "اليوم" : `قبل ${toArabicDigits(gone)} يوم`} />
        <Fact label="المجموع" value={formatPrice(c.spent)} />
      </dl>
      {(c.next_visit || c.no_shows > 0) && (
        <p className="text-sm text-muted">
          {c.next_visit && <>الموعد القادم: {formatDateAr(c.next_visit)}</>}
          {c.next_visit && c.no_shows > 0 && " · "}
          {c.no_shows > 0 && <span className="text-[#7A4113]">لم يحضر {toArabicDigits(c.no_shows)} مرة</span>}
        </p>
      )}
    </li>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-sand py-2">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="text-sm font-bold">{value}</dd>
    </div>
  );
}
