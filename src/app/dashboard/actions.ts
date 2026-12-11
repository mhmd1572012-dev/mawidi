"use server";

import { revalidatePath } from "next/cache";
import { setBookingStatus, type BookingStatus } from "@/lib/repo";
import { requireShop } from "@/lib/guard";

const ALLOWED: BookingStatus[] = ["confirmed", "arrived", "done", "no_show", "cancelled"];

export async function setStatusAction(formData: FormData): Promise<void> {
  // Only the signed-in owner, and only bookings of their own shop (checked in setBookingStatus).
  const { shop } = await requireShop();
  const status = String(formData.get("status")) as BookingStatus;
  const id = Number(formData.get("id"));
  if (!ALLOWED.includes(status) || !Number.isInteger(id)) return;
  await setBookingStatus(shop.id, id, status);
  revalidatePath("/dashboard");
}
