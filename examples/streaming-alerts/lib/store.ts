/**
 * The in-memory settings store.
 *
 * A single `Map<shopId, ShopSettings>`. A row is created at install time (the
 * OAuth callback) and removed when Fourthwall delivers PLATFORM_APP_DISCONNECTED.
 * It holds everything the runtime keys off: the install ID in the webhook URL,
 * the overlay key in the overlay and stream URLs,
 * the registered subscription ids (for clean re-install teardown), and the three
 * creator-controlled toggles the embedded settings page edits.
 *
 * Note what is NOT here: the OAuth access token. In an embed-first app the token
 * is only needed transiently — during the install callback, to register the
 * webhooks — so we use it and let it go. The embedded settings page proves shop
 * identity by HMAC, not by holding a token.
 *
 * Deliberately NOT persisted: this resets on every server restart. A production
 * integration would back it with a database. Keeping it in memory is what keeps
 * the architecture legible.
 *
 * Stashed on `globalThis` because pages and route handlers otherwise get separate
 * copies, in `next start` too, and dev hot-reload would start an empty one.
 */

import { randomBytes, randomUUID } from "node:crypto";

export interface ShopSettings {
  shopId: string;
  /** New on every install and part of the webhook URL, so it tells installs apart. */
  installId: string;
  /** Secret part of the overlay and stream URLs. A shop ID isn't secret, so never use it there. */
  overlayKey: string;
  /** The subscription ids registered on install, deleted on re-install. */
  webhookIds: string[];
  /** Master kill switch. When false, no event fires to any connected overlay. */
  enabled: boolean;
  /** Off until the creator turns it on. When false, alerts say "A supporter". */
  showNames: boolean;
  /** Off until the creator turns it on. A message can contain a name, so it's separate. */
  showMessages: boolean;
}

const globalForStore = globalThis as unknown as { __streamingAlertsStore?: Map<string, ShopSettings> };

const settings: Map<string, ShopSettings> =
  globalForStore.__streamingAlertsStore ?? (globalForStore.__streamingAlertsStore = new Map());

/** Look up a shop's settings. */
export function getSettings(shopId: string): ShopSettings | undefined {
  return settings.get(shopId);
}

/** Find the row an overlay or stream URL belongs to. */
export function getSettingsByOverlayKey(key: string): ShopSettings | undefined {
  return [...settings.values()].find((row) => row.overlayKey === key);
}

const newOverlayKey = () => randomBytes(32).toString("base64url");

/** Alerts are published to the row's current key, so the old one goes silent. */
export function replaceOverlayKey(row: ShopSettings): void {
  row.overlayKey = newOverlayKey();
}

export function overlayUrl(row: ShopSettings): string {
  return `${process.env.NEXT_PUBLIC_BASE_URL ?? ""}/overlay/${row.overlayKey}`;
}

/**
 * Start a shop's row. Call it on every install: a new row replaces the old one,
 * so events sent to an earlier install's webhook URL no longer match, the old
 * overlay URL stops working, and names and messages are off again.
 */
export function addSettings(shopId: string): ShopSettings {
  const row: ShopSettings = {
    shopId,
    installId: randomUUID(),
    overlayKey: newOverlayKey(),
    webhookIds: [],
    enabled: true,
    showNames: false,
    showMessages: false,
  };
  settings.set(shopId, row);
  return row;
}

/** Patch the creator-controlled toggles. */
export function updateSettings(
  row: ShopSettings,
  patch: Partial<Pick<ShopSettings, "enabled" | "showNames" | "showMessages">>,
): void {
  if (patch.enabled !== undefined) row.enabled = patch.enabled;
  if (patch.showNames !== undefined) row.showNames = patch.showNames;
  if (patch.showMessages !== undefined) row.showMessages = patch.showMessages;
}

/** Forget a shop's row (called when the platform app is disconnected). */
export function removeSettings(shopId: string): void {
  settings.delete(shopId);
}
