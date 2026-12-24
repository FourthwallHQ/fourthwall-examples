import { handleDonation, handleOrder, type AlertPayload } from "@/lib/alert";
import { publish } from "@/lib/channel";
import { SIGNATURE_HEADER, verifyWebhookSignature } from "@/lib/hmac";
import { getSettings, removeSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

const DISCONNECT_TYPE = "PLATFORM_APP_DISCONNECTED";

/**
 * A tiny in-memory dedupe set. Fourthwall may deliver the same event more than
 * once (at-least-once delivery); we drop repeats so an alert never fires twice.
 * Capped FIFO so it can't grow unbounded. On globalThis to survive dev reloads.
 */
const DEDUPE_CAP = 1000;
const globalForDedupe = globalThis as unknown as { __streamingAlertsSeen?: Set<string> };
const seen: Set<string> = globalForDedupe.__streamingAlertsSeen ?? (globalForDedupe.__streamingAlertsSeen = new Set());

function alreadySeen(eventId: string): boolean {
  if (seen.has(eventId)) return true;
  seen.add(eventId);
  if (seen.size > DEDUPE_CAP) {
    // Evict the oldest insertion (Set preserves insertion order).
    seen.delete(seen.values().next().value as string);
  }
  return false;
}

/** The bits of the raw webhook envelope we read (the rest passes through to shaping). */
interface WebhookBody {
  id: string;
  type: string;
  shopId: string;
  testMode: boolean;
  data: unknown;
}

/**
 * POST /api/webhooks/:installId — the receiver Fourthwall calls on orders, tips,
 * and the one-time disconnect notice.
 *
 * Order of operations matters:
 *   1. verify the signature over the RAW body → 401 if it's missing or wrong
 *   2. find the event's own shop; skip unknown shops and earlier installs
 *   3. dedupe on event id
 *   4. PLATFORM_APP_DISCONNECTED → forget the row, ack
 *   5. respect the enabled kill switch
 *   6. shape the payload (privacy transform applied inside)
 *   7. publish to the in-memory channel, return 200 immediately
 *
 * Fire-and-forget: if no overlay is connected, publish drops it — still 200.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ installId: string }> },
): Promise<Response> {
  const hmacKey = process.env.FOURTHWALL_APP_HMAC_KEY;
  if (!hmacKey) {
    console.error("[webhooks] FOURTHWALL_APP_HMAC_KEY is not set");
    return Response.json({ error: "server_not_configured" }, { status: 500 });
  }

  // 1. The signature covers the bytes as sent, so check it before parsing them.
  const rawBody = Buffer.from(await request.arrayBuffer());
  if (!verifyWebhookSignature(rawBody, request.headers.get(SIGNATURE_HEADER), hmacKey)) {
    return Response.json({ error: "invalid_signature" }, { status: 401 });
  }
  const body: WebhookBody = JSON.parse(rawBody.toString());

  // 2. Never fall back to another shop: the alert would play on the wrong stream.
  const { installId } = await params;
  const row = getSettings(body.shopId);
  if (!row || row.installId !== installId) {
    return Response.json({ received: true, ignored: true });
  }

  // 3. Two deliveries with the same event id are the same event.
  if (alreadySeen(body.id)) {
    return Response.json({ received: true, deduped: true });
  }

  // 4. Disconnect notice: the creator uninstalled the app, so forget the local
  //    row. A test event isn't a real uninstall.
  if (body.type === DISCONNECT_TYPE && !body.testMode) {
    removeSettings(row.shopId);
    return Response.json({ received: true, disconnected: true });
  }

  // 5. Master kill switch — ack but fire nothing while alerts are off.
  if (!row.enabled) {
    return Response.json({ received: true, disabled: true });
  }

  // 6. Shape — the privacy transform lives inside handleOrder/handleDonation.
  let payload: AlertPayload | null = null;
  if (body.type === "ORDER_PLACED") {
    payload = handleOrder(body.data as never, row.showSupporterName);
  } else if (body.type === "DONATION") {
    payload = handleDonation(body.data as never, row.showSupporterName);
  }

  // 7. Publish (or no-op for event types we don't render) and ack.
  if (payload) {
    publish(row.shopId, payload);
  }
  return Response.json({ received: true });
}
