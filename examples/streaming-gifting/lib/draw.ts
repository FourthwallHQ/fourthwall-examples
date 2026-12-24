/**
 * Draw orchestration — the integrator's half of the gifting flow, with a mock
 * chat standing in for live stream chat.
 *
 * Fourthwall starts a draw when a supporter buys a gift offer or a draw is redone,
 * and sends it on the `GIFT_DRAW_STARTED` webhook. This app opens a short entry
 * window, collects `!enter` from chat (deduped by user), and when the window closes
 * picks up to one winner per gift at random and finishes the draw with them. Entry
 * collection (mock chat → `addEntry`) is the one surface a real integration swaps
 * for live chat, Discord, or a web form.
 */
import { finishGiftDraw, type GiftDraw } from './fourthwall';
import { connectionWithOpenDraw, getAccessToken, getConnection, type Connection } from './store';
import { publish } from './channel';

export interface Participant {
  userId: string;
  userName: string;
}

export interface Draw {
  /** `failed`: the same winners can be sent again. `ended`: too late, so nobody won. */
  status: 'idle' | 'open' | 'sending' | 'failed' | 'ended' | 'finished';
  id: string;
  /** The gifted offer's display name. */
  offerName: string;
  /** Number of gifts in the draw = the max number of winners. */
  quantity: number;
  /** Who funded the gift (for the chat announcement). */
  supporterName?: string;
  /** The deduped entry set. */
  entrants: Participant[];
  /** The picked winners (≤ gift count). */
  winners: Participant[];
  /** The names of the winners that Fourthwall has. After a restart, they can differ from ours. */
  winnerNames?: string[];
  /** Where every winner claims their gift, once Fourthwall has the winners. */
  redeemUri?: string;
  /** Epoch ms when the entry window auto-closes — drives the countdown. */
  endsAt?: number;
  /** The "!ENTER to win" chat announcement, shown when the draw opens. */
  announcement?: string;
}

export function idleDraw(): Draw {
  return { status: 'idle', id: '', offerName: '', quantity: 0, entrants: [], winners: [] };
}

export function getDraw(shopId: string): Draw {
  return getConnection(shopId)?.draw ?? idleDraw();
}

function clearTimer(connection: Connection): void {
  if (connection.timer) {
    clearTimeout(connection.timer);
    connection.timer = undefined;
  }
}

/** The open announcement, matching the real gifting bot's wording. */
function openAnnouncement(offerName: string, quantity: number, supporter: string, seconds: number): string {
  const gifted = quantity > 1 ? `gifted ${quantity} ${offerName}` : `gifted a ${offerName}`;
  return `NEW GIVEAWAY - !ENTER TO WIN. ${supporter} ${gifted} to the chat. Type !ENTER in the next ${seconds} seconds for a chance to win.`;
}

/**
 * Open a draw that Fourthwall started: open the entry window and schedule the
 * auto-close. One draw at a time — a second draw is ignored while one is open, or
 * while its winners can still be sent again.
 */
export function openDraw(shopId: string, started: GiftDraw): void {
  const connection = getConnection(shopId);
  if (!connection || connection.seenDraws.has(started.id)) return; // a repeated delivery
  connection.seenDraws.add(started.id);
  const current = connection.draw;
  if (current.status === 'open' || current.status === 'sending') return;
  if (current.status === 'failed' && Date.now() < (current.endsAt ?? 0) + 60_000) return;

  // Count from the draw's start: the webhook can arrive late, even after the entry window.
  const endsAt = Date.parse(started.createdAt) + started.durationSeconds * 1000;
  const secondsLeft = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
  const supporter = started.username?.trim() || 'Anonymous';
  const quantity = started.gifts.length;
  connection.draw = {
    status: 'open',
    id: started.id,
    offerName: started.offer.name,
    quantity,
    supporterName: supporter,
    entrants: [],
    winners: [],
    endsAt,
    announcement: openAnnouncement(started.offer.name, quantity, supporter, secondsLeft),
  };

  clearTimer(connection);
  connection.timer = setTimeout(() => {
    void finishDraw(shopId, started.id).catch((error) => console.error('auto-close finish failed', error));
  }, secondsLeft * 1000);

  publish(shopId, connection.draw);
}

/**
 * Add an entrant while a draw is open. `!enter` is matched case-insensitively by
 * the chat route; here we just dedupe by `userId` (entering twice counts once).
 */
export function addEntry(shopId: string, participant: Participant): { entered: boolean; entrants: number } {
  const connection = getConnection(shopId);
  if (!connection || connection.draw.status !== 'open') {
    return { entered: false, entrants: connection?.draw.entrants.length ?? 0 };
  }
  const already = connection.draw.entrants.some((e) => e.userId === participant.userId);
  if (!already) {
    connection.draw.entrants.push({ userId: participant.userId, userName: participant.userName });
    publish(shopId, connection.draw);
  }
  return { entered: !already, entrants: connection.draw.entrants.length };
}

/** Pick up to `count` unique winners at random from the entrant pool. */
function pickWinners(entrants: Participant[], count: number): Participant[] {
  const pool = [...entrants];
  const winners: Participant[] = [];
  while (winners.length < count && pool.length > 0) {
    const [picked] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    winners.push(picked);
  }
  return winners;
}

/**
 * Close the window, pick one winner per gift at random, and finish the draw with them
 * (an empty pool finishes with no winners). After a failed call, this sends the same
 * winners again, never a new pick. The status is flipped synchronously before any
 * async work so a manual draw and the auto-close timer can't double-fire.
 */
export async function finishDraw(shopId: string, drawId: string): Promise<Draw> {
  const connection = getConnection(shopId);
  if (!connection) throw new Error('Shop is not connected');
  const { draw } = connection;
  if (draw.id !== drawId) return draw; // a click for an earlier draw
  if (draw.status !== 'open' && draw.status !== 'failed') return draw; // already drawn

  clearTimer(connection);
  if (draw.status === 'open') draw.winners = pickWinners(draw.entrants, draw.quantity);
  draw.status = 'sending'; // claim synchronously so a concurrent finish bails
  publish(shopId, draw);

  try {
    const { gifts } = await finishGiftDraw(await getAccessToken(connection), draw.id, draw.winners);
    const won = gifts.flatMap((gift) => gift.winner ?? []);
    draw.winnerNames = won.map((winner) => winner.username ?? 'unknown');
    draw.redeemUri = won[0]?.redeemUri;
    // No winner in the reply: the draw ended before Fourthwall got ours.
    draw.status = draw.winners.length > 0 && !draw.redeemUri ? 'ended' : 'finished';
  } catch (error) {
    draw.status = 'failed';
    throw error;
  } finally {
    publish(shopId, draw);
  }
  return draw;
}

/** Resolve the shop currently collecting entries — the mock chat's target. */
export function shopWithOpenDraw(): string | undefined {
  return connectionWithOpenDraw()?.shopId;
}
