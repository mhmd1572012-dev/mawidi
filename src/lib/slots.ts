// Pure slot calculation: which start times can take a booking of a given length.

export type Interval = { start: number; end: number }; // minutes from midnight, end exclusive

export type SlotInput = {
  open: Interval | null; // null = closed that day
  busy: Interval[]; // existing, non-cancelled bookings
  duration: number; // minutes needed
  step?: number; // grid between start times
  notBefore?: number; // e.g. "now" + lead time when the date is today
};

export type Slot = { start: number; available: boolean };

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Every grid time inside opening hours where the whole service fits,
 * marked unavailable when it clashes with a booking or is already past.
 */
export function computeSlots({ open, busy, duration, step = 30, notBefore = 0 }: SlotInput): Slot[] {
  if (!open || duration <= 0) return [];
  const slots: Slot[] = [];
  for (let start = open.start; start + duration <= open.end; start += step) {
    const candidate = { start, end: start + duration };
    const clash = busy.some((b) => overlaps(candidate, b));
    slots.push({ start, available: !clash && start >= notBefore });
  }
  return slots;
}
