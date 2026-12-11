import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { BackIcon } from "@/components/brand";
import { requireShop } from "@/lib/guard";
import { addDays, isValidISODate, nowInZone } from "@/lib/format";
import { getServices, OWNER_WINDOW_DAYS } from "@/lib/repo";
import { NewBookingForm } from "./new-booking-form";

export const metadata = { title: "موعد جديد – موعدي" };

export default function NewBookingPage({ searchParams }: PageProps<"/calendar/new">) {
  return (
    <main className="mx-auto w-full max-w-md min-h-screen px-5 pt-5 pb-10 flex flex-col gap-4">
      <Suspense fallback={<p className="text-muted p-4">جارٍ التحميل…</p>}>
        <NewBooking searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function NewBooking({ searchParams }: { searchParams: PageProps<"/calendar/new">["searchParams"] }) {
  const { shop } = await requireShop();
  const { d } = await searchParams;
  await io();
  const today = nowInZone(shop.timezone).date;
  const last = addDays(today, OWNER_WINDOW_DAYS - 1);
  const date = isValidISODate(d) && d >= today && d <= last ? d : today;

  return (
    <>
      <div className="flex items-center gap-2">
        <Link href={`/calendar?d=${date}`} aria-label="رجوع للتقويم" className="size-11 grid place-items-center rounded-full -ms-2">
          <BackIcon />
        </Link>
        <h1 className="text-[22px] font-bold">موعد جديد</h1>
      </div>
      <NewBookingForm services={await getServices(shop.id)} initialDate={date} minDate={today} maxDate={last} />
    </>
  );
}
