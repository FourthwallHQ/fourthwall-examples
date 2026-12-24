import { getConnection } from '@/lib/store';
import { getVerifiedShopId } from '@/lib/embeddedSettings';
import { finishDraw } from '@/lib/draw';

export const dynamic = 'force-dynamic';

/**
 * "Draw now" closes the entry window early: pick the winners and send them to
 * Fourthwall. After a failed call, "Send again" sends the same winners. The
 * auto-close timer does the first try when the window elapses.
 */
export async function POST(request: Request) {
  const verified = getVerifiedShopId(request);
  if ('response' in verified) return verified.response;

  const shopId = verified.shopId;
  if (!getConnection(shopId)) {
    return Response.json({ error: 'Shop is not connected' }, { status: 404 });
  }

  try {
    const { drawId } = (await request.json()) as { drawId: string };
    const draw = await finishDraw(shopId, drawId);
    return Response.json({ status: draw.status, winners: draw.winnerNames });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to finish draw';
    return Response.json({ error: message }, { status: 502 });
  }
}
