/**
 * Whether the demo shop `/salon-ahmed` (owner phone 0500000000) is created and linked from the home page.
 * Off by default in production, so a real deployment never ships a shop anyone could sign in to.
 * Set MAWIDI_SEED_DEMO=1 to turn it on, or MAWIDI_SEED_DEMO=0 to turn it off in development.
 */
export function demoEnabled(): boolean {
  const flag = process.env.MAWIDI_SEED_DEMO;
  if (flag === "1") return true;
  if (flag === "0") return false;
  return process.env.NODE_ENV !== "production";
}
