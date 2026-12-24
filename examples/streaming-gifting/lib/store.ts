/**
 * The in-memory store. Holds, per connected shop: the tokens, the webhook
 * subscription ids, and the current `Draw`. Everything resets on restart — no
 * database, by design.
 *
 * Stashed on `globalThis` so it survives Next.js dev hot-reloads (the same
 * primitive the alerts example uses for its in-memory state).
 */
import type { Draw } from './draw';
import { requestTokens, type Tokens } from './fourthwall';

export interface Connection {
  shopId: string;
  domain?: string;
  tokens: Tokens;
  /** The token renewal in progress, if any. */
  renewal?: Promise<void>;
  /** The registered webhook subscription ids (deleted on disconnect). */
  webhookIds: string[];
  draw: Draw;
  /** The ID of every draw we got, so a repeated webhook delivery is ignored. */
  seenDraws: Set<string>;
  /** Non-serialized: the current draw's auto-close timer. */
  timer?: ReturnType<typeof setTimeout>;
}

const globalForStore = globalThis as unknown as {
  __sgConnections?: Map<string, Connection>;
};

const connections: Map<string, Connection> =
  globalForStore.__sgConnections ?? (globalForStore.__sgConnections = new Map());

export function getConnection(shopId: string): Connection | undefined {
  return connections.get(shopId);
}

export function setConnection(connection: Connection): void {
  connections.set(connection.shopId, connection);
}

async function renewTokens(connection: Connection): Promise<void> {
  const refresh_token = connection.tokens.refreshToken;
  try {
    connection.tokens = await requestTokens({ grant_type: 'refresh_token', refresh_token });
  } finally {
    connection.renewal = undefined;
  }
}

/**
 * The access token for every API call. A renewal starts shortly before it expires, and
 * calls use the current token until its last seconds, then wait for the new one. Calls
 * at the same time share one renewal, because a refresh token may work only once.
 */
export async function getAccessToken(connection: Connection): Promise<string> {
  const timeLeft = connection.tokens.expiresAt - Date.now();
  if (timeLeft < 30_000 && !connection.renewal) {
    connection.renewal = renewTokens(connection);
    connection.renewal.catch(() => {}); // only matters to a call that waits for it below
  }
  // Our clock starts when the token arrives, so it really expires a little earlier.
  if (timeLeft <= 5_000) await connection.renewal;
  return connection.tokens.accessToken;
}

/** Forget a shop (on uninstall). Clears any pending auto-close timer first. */
export function removeConnection(shopId: string): void {
  const connection = connections.get(shopId);
  if (connection?.timer) clearTimeout(connection.timer);
  connections.delete(shopId);
}

export function allConnections(): Connection[] {
  return [...connections.values()];
}

/** The connection (if any) that currently has an open draw collecting entries. */
export function connectionWithOpenDraw(): Connection | undefined {
  return allConnections().find((c) => c.draw.status === 'open');
}
