// Page and action guards for the owner area.
import { redirect } from "next/navigation";
import { currentOwner, type Owner } from "./auth";
import { getShopByOwner, type Shop } from "./repo";

export async function requireOwner(): Promise<Owner> {
  const owner = await currentOwner();
  if (!owner) redirect("/login");
  return owner;
}

export async function requireShop(): Promise<{ owner: Owner; shop: Shop }> {
  const owner = await requireOwner();
  const shop = await getShopByOwner(owner.id);
  if (!shop) redirect("/setup");
  return { owner, shop };
}
