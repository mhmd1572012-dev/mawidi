"use server";

import { revalidatePath } from "next/cache";
import { getShopBySlug, setBookingStatus, type BookingStatus } from "@/lib/repo";
import { DEMO_SLUG } from "./demo";

const ALLOWED: BookingStatus[] = ["confirmed", "arrived", "done", "no_show", "cancelled"];

// TODO(auth): replace the demo shop with the signed-in owner's shop once phone login exists.
export async function setStatusAction(formData: FormData): Promise<void> {
  const shop = getShopBySlug(DEMO_SLUG);
  const status = String(formData.get("status")) as BookingStatus;
  const id = Number(formData.get("id"));
  if (!shop || !ALLOWED.includes(status) || !Number.isInteger(id)) return;
  setBookingStatus(shop.id, id, status);
  revalidatePath("/dashboard");
}
