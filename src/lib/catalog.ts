// Business types and the services we suggest for each during setup.
import type { ServiceDraft } from "./repo";

export const CATEGORIES = [
  { id: "barber", label: "حلاق" },
  { id: "salon", label: "صالون نسائي" },
  { id: "clinic", label: "عيادة" },
  { id: "spa", label: "سبا ومساج" },
  { id: "coach", label: "مدرب رياضي" },
  { id: "other", label: "نشاط آخر" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const SUGGESTED: Record<CategoryId, ServiceDraft[]> = {
  barber: [
    { name: "قص شعر", duration_min: 30, price: 40 },
    { name: "تهذيب اللحية", duration_min: 20, price: 25 },
    { name: "قص + لحية", duration_min: 45, price: 55 },
    { name: "قص شعر أطفال", duration_min: 20, price: 30 },
    { name: "تنظيف بشرة", duration_min: 40, price: 70 },
  ],
  salon: [
    { name: "قص وتسشوار", duration_min: 60, price: 120 },
    { name: "صبغة", duration_min: 120, price: 250 },
    { name: "مانيكير", duration_min: 45, price: 80 },
    { name: "باديكير", duration_min: 60, price: 100 },
    { name: "تسريحة مناسبات", duration_min: 90, price: 300 },
  ],
  clinic: [
    { name: "كشف", duration_min: 20, price: 150 },
    { name: "مراجعة", duration_min: 15, price: 0 },
    { name: "استشارة", duration_min: 30, price: 200 },
  ],
  spa: [
    { name: "مساج استرخاء", duration_min: 60, price: 200 },
    { name: "مساج عميق", duration_min: 60, price: 250 },
    { name: "حمام مغربي", duration_min: 45, price: 150 },
  ],
  coach: [
    { name: "حصة تدريب خاصة", duration_min: 60, price: 150 },
    { name: "تقييم لياقة", duration_min: 30, price: 100 },
    { name: "حصة تجريبية", duration_min: 30, price: 0 },
  ],
  other: [{ name: "موعد", duration_min: 30, price: 0 }],
};

export function isCategory(v: string): v is CategoryId {
  return CATEGORIES.some((c) => c.id === v);
}

/** Saturday-first order, as most of the region reads the week. */
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
