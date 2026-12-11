import { Suspense } from "react";
import { requireOwner } from "@/lib/guard";
import { getShopByOwner } from "@/lib/repo";
import { Steps } from "./steps";
import { ShopForm } from "./shop-form";

export const metadata = { title: "بيانات المحل – موعدي" };

export default function SetupPage() {
  return (
    <main className="mx-auto w-full max-w-md min-h-screen px-5 pt-4 pb-7 flex flex-col gap-5">
      <Suspense fallback={<p className="text-muted">جارٍ التحميل…</p>}>
        <Step1 />
      </Suspense>
    </main>
  );
}

async function Step1() {
  const owner = await requireOwner();
  const shop = await getShopByOwner(owner.id);
  return (
    <>
      <Steps step={1} />
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">عرّفنا على محلك</h1>
        <p className="text-sm text-muted">هذه البيانات تظهر لزبائنك في صفحة الحجز.</p>
      </div>
      <ShopForm
        initial={{
          name: shop?.name ?? "",
          category: shop?.category ?? "barber",
          district: shop?.district ?? "",
          slug: shop?.slug ?? "",
        }}
      />
    </>
  );
}
