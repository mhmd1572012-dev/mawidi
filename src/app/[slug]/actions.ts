"use server";

import { after } from "next/server";
import { deliverAll } from "@/lib/outbox";
import { revalidatePath } from "next/cache";
import { normalizePhone } from "@/lib/format";
import { normalizeEmail } from "@/lib/email";
import {
  BOOKING_WINDOW_DAYS,
  cancelBookingByCustomer,
  createBooking,
  getServices,
  getShopBySlug,
  getSlots,
} from "@/lib/repo";
import type { Slot } from "@/lib/slots";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

async function durationFor(shopId: number, serviceIds: number[]): Promise<number> {
  return (await getServices(shopId))
    .filter((s) => serviceIds.includes(s.id))
    .reduce((sum, s) => sum + s.duration_min, 0);
}

export async function getSlotsAction(slug: string, date: string, serviceIds: number[]): Promise<Slot[]> {
  const shop = await getShopBySlug(slug);
  if (!shop || !ISO_DATE.test(date) || !Array.isArray(serviceIds) || serviceIds.length > 10) return [];
  const duration = await durationFor(shop.id, serviceIds.map(Number));
  if (duration === 0) return [];
  return getSlots(shop, date, duration);
}

export type BookState = { error: string | null; code: string | null };

export async function bookAction(input: {
  slug: string;
  serviceIds: number[];
  date: string;
  start: number;
  name: string;
  phone: string;
  email: string;
}): Promise<BookState> {
  const shop = await getShopBySlug(String(input.slug));
  if (!shop) return { error: "المحل غير موجود.", code: null };

  const name = String(input.name ?? "").trim().slice(0, 60);
  if (name.length < 2) return { error: "اكتب اسمك من فضلك.", code: null };
  const phone = normalizePhone(String(input.phone ?? ""));
  if (!phone) return { error: "رقم الجوال غير صحيح. مثال: 05XXXXXXXX", code: null };
  const email = normalizeEmail(String(input.email ?? ""));
  if (!email) return { error: "البريد الإلكتروني غير صحيح. مثال: name@gmail.com", code: null };
  if (!ISO_DATE.test(input.date) || !Number.isInteger(input.start)) {
    return { error: "اختر يوماً ووقتاً.", code: null };
  }
  const serviceIds = Array.isArray(input.serviceIds) ? input.serviceIds.slice(0, 10).map(Number) : [];

  const result = await createBooking({ shop, serviceIds, date: input.date, start: input.start, customerName: name, customerPhone: phone, customerEmail: email });
  if (!result.ok) {
    return {
      error:
        result.error === "slot_taken"
          ? "للأسف حُجز هذا الوقت قبل لحظات. اختر وقتاً آخر."
          : `تعذّر الحجز. تأكد من اختيار خدمة ووقت خلال ${BOOKING_WINDOW_DAYS} يوماً القادمة.`,
      code: null,
    };
  }
  sendConfirmationSoon();
  revalidatePath("/dashboard");
  return { error: null, code: result.code };
}

export async function cancelAction(formData: FormData): Promise<void> {
  const shop = await getShopBySlug(String(formData.get("slug")));
  if (!shop) return;
  if (await cancelBookingByCustomer(shop.id, String(formData.get("code")))) sendConfirmationSoon();
  revalidatePath(`/${shop.slug}/b/${formData.get("code")}`);
  revalidatePath("/dashboard");
}

/** Send the new messages once the response is out, instead of waiting for the schedule. */
function sendConfirmationSoon() {
  after(() => deliverAll({ limit: 10 }).catch((err) => console.error("[outbox] immediate send failed:", err)));
}
