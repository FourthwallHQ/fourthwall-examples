import { SIGNATURE_HEADER, verifySignature } from '@/lib/hmac';
import { allConnections, getConnection, removeConnection } from '@/lib/store';
import { openDraw } from '@/lib/draw';
import type { GiftDraw } from '@/lib/fourthwall';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Webhook receiver. Verifies the HMAC signature against the app's HMAC key (401 on
 * mismatch), then: on `GIFT_DRAW_STARTED` opens an entry-collection window for the
 * draw; on `PLATFORM_APP_DISCONNECTED` forgets the shop.
 */
export async function POST(request: Request) {
  const appHmacKey = process.env.FOURTHWALL_APP_HMAC_KEY;
  if (!appHmacKey) {
    return Response.json({ error: 'FOURTHWALL_APP_HMAC_KEY is not set' }, { status: 500 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get(SIGNATURE_HEADER);

  // The signature is keyed on the app's single HMAC key — verify before anything else.
  if (!verifySignature(rawBody, appHmacKey, signature)) {
    return Response.json({ error: 'Invalid signature' }, { status: 401 });
  }

  // Resolve the connection from the registered ?shopId. Only a URL without one falls
  // back to the only connected shop (the demo's single-shop happy path).
  const shopId = new URL(request.url).searchParams.get('shopId');
  const connections = allConnections();
  const onlyShop = connections.length === 1 ? connections[0] : undefined;
  const connection = shopId ? getConnection(shopId) : onlyShop;

  if (!connection) {
    return Response.json({ error: 'Unknown shop' }, { status: 404 });
  }

  let event: { type?: string; data?: GiftDraw } = {};
  try {
    event = JSON.parse(rawBody) as { type?: string; data?: GiftDraw };
  } catch {
    // Non-JSON body — nothing to do.
  }

  if (event.type === 'GIFT_DRAW_STARTED' && event.data) {
    openDraw(connection.shopId, event.data);
  } else if (event.type === 'PLATFORM_APP_DISCONNECTED') {
    // The creator uninstalled the app — forget the shop (and its open draw timer).
    removeConnection(connection.shopId);
  }

  return Response.json({ received: true });
}
