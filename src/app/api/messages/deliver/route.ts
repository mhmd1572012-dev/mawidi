// Sends due WhatsApp messages (confirmations and the reminders two hours before
// each appointment). Vercel's scheduler calls it every 15 minutes: see the
// "deliver-whatsapp" schedule in vercel.json. On Vercel the function is private,
// only the scheduler can invoke it. Running it twice at once is harmless.
import { handleSchedule } from "@vercel/schedules";
import { deliverDueMessages, type DeliveryReport } from "@/lib/outbox";

export const maxDuration = 60;

const BATCH = 50;
const MAX_BATCHES = 10;

export const POST = handleSchedule(async (meta) => {
  const total: DeliveryReport = { configured: true, sent: 0, skipped: 0, retrying: 0, failed: 0 };
  for (let i = 0; i < MAX_BATCHES; i++) {
    const r = await deliverDueMessages({ limit: BATCH });
    total.configured = r.configured;
    total.sent += r.sent;
    total.skipped += r.skipped;
    total.retrying += r.retrying;
    total.failed += r.failed;
    total.stoppedBy = r.stoppedBy;
    if (!r.configured || r.stoppedBy || r.sent + r.skipped + r.retrying + r.failed < BATCH) break;
  }
  console.log(`[whatsapp] ${meta.name} ${meta.executionId}: ${JSON.stringify(total)}`);
});
