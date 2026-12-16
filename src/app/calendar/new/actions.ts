"use server";

import { after } from "next/server";
import { deliverDueMessages } from "@/lib/outbox";
import { redirect } from "next/navigation";
import { isValidISODate, normalizePhone } from "@/lib/format";
import { requireShop } from "@/lib/guard";
import { createBooking, getServices, getSlots, OWNER_WINDOW_DAYS } from "@/lib/repo";
import type { Slot } from "@/lib/slots";

function cleanIds(ids: unknown): number[] {
  return Array.isArray(ids) ? ids.slice(0, 10).map(Number).filter(Number.isInteger) : [];
}

export async function ownerSlotsAction(date: string, serviceIds: number[]): Promise<Slot[]> {
  const { shop } = await requireShop();
  if (!isValidISODate(date)) return [];
  const ids = cleanIds(serviceIds);
  const duration = (await getServices(shop.id))
    .filter((s) => ids.includes(s.id))
    .reduce((sum, s) => sum + s.duration_min, 0);
  if (duration === 0) return [];
  return getSlots(shop, date, duration, { byOwner: true });
}

export async function addBookingAction(input: {
  serviceIds: number[];
  date: string;
  start: number;
  name: string;
  phone: string;
  notify: boolean;
}): Promise<{ error: string }> {
  const { shop } = await requireShop();
  const name = String(input.name ?? "").trim().slice(0, 60);
  if (name.length < 2) return { error: "اكتب اسم الزبون." };
  const phone = normalizePhone(String(input.phone ?? ""));
  if (!phone) return { error: "رقم الجوال غير صحيح. مثال: 05XXXXXXXX" };
  if (!isValidISODate(input.date) || !Number.isInteger(input.start)) return { error: "اختر اليوم والوقت." };

  const result = await createBooking({
    shop,
    serviceIds: cleanIds(input.serviceIds),
    date: input.date,
    start: input.start,
    customerName: name,
    customerPhone: phone,
    byOwner: true,
    notify: input.notify === true,
  });
  if (!result.ok) {
    return {
      error:
        result.error === "slot_taken"
          ? "هذا الوقت محجوز الآن. اختر وقتاً آخر."
          : `تعذّر الحفظ. اختر خدمة ووقتاً خلال ${OWNER_WINDOW_DAYS} يوماً القادمة.`,
    };
  }
  sendConfirmationSoon();
  redirect(`/calendar?d=${input.date}`);
}

/** Send the new booking's confirmation once the response is out, instead of waiting for the schedule. */
function sendConfirmationSoon() {
  after(() =>
    deliverDueMessages({ limit: 10 }).catch((err) => console.error("[whatsapp] immediate send failed:", err)),
  );
}
