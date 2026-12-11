import { Suspense } from "react";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { getBookableDays, getServices, getShopBySlug } from "@/lib/repo";
import { BookingFlow } from "./booking-flow";

export default function ShopPage({ params }: PageProps<"/[slug]">) {
  return (
    <Suspense fallback={<div className="p-10 text-center text-muted">جارٍ التحميل…</div>}>
      <ShopBooking params={params} />
    </Suspense>
  );
}

async function ShopBooking({ params }: { params: PageProps<"/[slug]">["params"] }) {
  const { slug } = await params;
  await io();
  const shop = await getShopBySlug(slug);
  if (!shop) notFound();

  const [services, days] = await Promise.all([getServices(shop.id), getBookableDays(shop)]);

  return (
    <main className="mx-auto w-full max-w-md min-h-screen flex flex-col">
      <header className="bg-brand text-white px-5 pt-6 pb-9">
        <p className="text-sm font-semibold opacity-90">موعدي</p>
        <div className="mt-4 flex items-center gap-3.5">
          <div className="size-16 shrink-0 rounded-2xl bg-white text-brand grid place-items-center text-2xl font-bold">
            {shop.name.charAt(0)}
          </div>
          <div>
            <h1 className="text-[22px] font-bold leading-snug">{shop.name}</h1>
            <p className="text-sm opacity-90">{shop.district}</p>
          </div>
        </div>
      </header>
      <div className="-mt-3 flex-1 rounded-t-3xl bg-sand">
        <BookingFlow slug={shop.slug} shopName={shop.name} services={services} days={days} />
      </div>
    </main>
  );
}
