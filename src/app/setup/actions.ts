"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireOwner, requireShop } from "@/lib/guard";
import { isCategory, SUGGESTED } from "@/lib/catalog";
import { checkSlug, replaceServices, saveShopInfo, setWeeklyHours, getShopByOwner, type ServiceDraft } from "@/lib/repo";

export type SetupState = { error: string | null };

export async function saveShopAction(_: SetupState, formData: FormData): Promise<SetupState> {
  const owner = await requireOwner();
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  const category = String(formData.get("category") ?? "");
  const district = String(formData.get("district") ?? "").trim().slice(0, 80);
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();

  if (name.length < 2) return { error: "اكتب اسم المحل." };
  if (!isCategory(category)) return { error: "اختر نوع النشاط." };
  const existing = await getShopByOwner(owner.id);
  const slugState = await checkSlug(slug, existing?.id);
  if (slugState === "invalid") {
    return { error: "الرابط يجب أن يكون من ٣ إلى ٣٠ حرفاً: أحرف إنجليزية صغيرة وأرقام وشرطة (-) فقط." };
  }
  if (slugState === "taken") return { error: "هذا الرابط مستخدم. جرّب رابطاً آخر." };

  await saveShopInfo(owner.id, owner.phone ?? "", { name, category, district, slug });
  redirect("/setup/services");
}

const MAX_SERVICES = 30;

export async function saveServicesAction(_: SetupState, formData: FormData): Promise<SetupState> {
  const { shop } = await requireShop();

  // Suggested rows: picked_<i>, price_<i>; custom rows: custom_name_<i>, custom_price_<i>, custom_duration_<i>.
  const suggestions = isCategory(shop.category) ? SUGGESTED[shop.category] : SUGGESTED.other;
  const services: ServiceDraft[] = [];
  suggestions.forEach((s, i) => {
    if (formData.get(`picked_${i}`) !== "on") return;
    const price = Number(formData.get(`price_${i}`));
    services.push({ name: s.name, duration_min: s.duration_min, price: Number.isFinite(price) && price >= 0 ? Math.round(price) : s.price });
  });
  for (let i = 0; i < 3; i++) {
    const name = String(formData.get(`custom_name_${i}`) ?? "").trim().slice(0, 60);
    if (!name) continue;
    const price = Math.max(0, Math.round(Number(formData.get(`custom_price_${i}`)) || 0));
    const duration = Number(formData.get(`custom_duration_${i}`));
    services.push({ name, price, duration_min: [15, 20, 30, 45, 60, 90, 120].includes(duration) ? duration : 30 });
  }
  if (services.length === 0) return { error: "اختر خدمة واحدة على الأقل." };

  const openMin = Number(formData.get("open"));
  const closeMin = Number(formData.get("close"));
  const openDays = formData.getAll("day").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!Number.isInteger(openMin) || !Number.isInteger(closeMin) || openMin < 0 || closeMin > 24 * 60 || closeMin <= openMin) {
    return { error: "وقت الإغلاق يجب أن يكون بعد وقت الفتح." };
  }
  if (openDays.length === 0) return { error: "اختر يوم عمل واحداً على الأقل." };

  await replaceServices(shop.id, services.slice(0, MAX_SERVICES));
  await setWeeklyHours(shop.id, { openMin, closeMin, openDays });
  revalidatePath(`/${shop.slug}`);
  redirect("/setup/ready");
}
