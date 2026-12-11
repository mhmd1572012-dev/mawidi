import { Suspense } from "react";
import { requireShop } from "@/lib/guard";
import { CATEGORIES, isCategory, SUGGESTED } from "@/lib/catalog";
import { getServices, getWeeklyHours } from "@/lib/repo";
import { Steps } from "../steps";
import { ServicesForm, type Row } from "./services-form";

export const metadata = { title: "الخدمات والدوام – موعدي" };

export default function ServicesPage() {
  return (
    <main className="mx-auto w-full max-w-md min-h-screen px-5 pt-4 pb-7 flex flex-col gap-5">
      <Suspense fallback={<p className="text-muted">جارٍ التحميل…</p>}>
        <Step2 />
      </Suspense>
    </main>
  );
}

async function Step2() {
  const { shop } = await requireShop();
  const category = isCategory(shop.category) ? shop.category : "other";
  const current = await getServices(shop.id);
  const suggestions = SUGGESTED[category];
  const firstTime = current.length === 0;

  const rows: Row[] = suggestions.map((s) => {
    const existing = current.find((c) => c.name === s.name);
    return {
      name: s.name,
      duration_min: s.duration_min,
      price: existing?.price ?? s.price,
      picked: firstTime ? true : Boolean(existing),
    };
  });
  const custom = current
    .filter((c) => !suggestions.some((s) => s.name === c.name))
    .slice(0, 3)
    .map((c) => ({ name: c.name, price: c.price, duration_min: c.duration_min }));
  const hours = (await getWeeklyHours(shop.id)) ?? { openMin: 15 * 60, closeMin: 23 * 60, openDays: [6, 0, 1, 2, 3, 4] };
  const label = CATEGORIES.find((c) => c.id === category)?.label ?? "";

  return (
    <>
      <Steps step={2} back="/setup" />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">خدماتك وأوقات دوامك</h1>
        <p className="text-sm text-muted">
          {category === "other" ? "أضف الخدمات التي تقدمها." : `اقترحنا خدمات شائعة لنشاط «${label}». اختر ما تقدمه وعدّل السعر.`}
        </p>
      </div>
      <ServicesForm rows={rows} custom={custom} hours={hours} />
    </>
  );
}
