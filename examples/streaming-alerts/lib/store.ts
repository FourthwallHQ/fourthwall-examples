/**
 * The in-memory settings store.
 *
 * A single `Map<shopId, ShopSettings>`. A row is created at install time (the
 * OAuth callback) and removed when Fourthwall delivers PLATFORM_APP_DISCONNECTED.
 * It holds everything the runtime keys off: the install ID in the webhook URL,
 * the registered subscription ids (for clean re-install teardown), and the two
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
 * Stashed on `globalThis` so Next.js dev hot-reload (which re-evaluates modules)
 * doesn't silently spin up a second, empty store.
 */

import { randomUUID } from "node:crypto";

export interface ShopSettings {
  shopId: string;
  /** New on every install and part of the webhook URL, so it tells installs apart. */
  installId: string;
  /** The subscription ids registered on install, deleted on re-install. */
  webhookIds: string[];
  /** Master kill switch. When false, no event fires to any connected overlay. */
  enabled: boolean;
  /** When false, the receiver replaces the supporter's real name with "Anonymous". */
  showSupporterName: boolean;
}

const globalForStore = globalThis as unknown as { __streamingAlertsStore?: Map<string, ShopSettings> };

const settings: Map<string, ShopSettings> =
  globalForStore.__streamingAlertsStore ?? (globalForStore.__streamingAlertsStore = new Map());

/** Look up a shop's settings. */
export function getSettings(shopId: string): ShopSettings | undefined {
  return settings.get(shopId);
}

/**
 * Start a shop's row. Call it on every install: a new row replaces the old one,
 * so events sent to an earlier install's webhook URL no longer match.
 */
export function addSettings(shopId: string): ShopSettings {
  const row: ShopSettings = {
    shopId,
    installId: randomUUID(),
    webhookIds: [],
    enabled: true,
    showSupporterName: true,
  };
  settings.set(shopId, row);
  return row;
}

/**
 * Patch the creator-controlled toggles. Lazily creates a row if none exists yet
 * (a shop viewing settings before install, or a local preview) so the toggles
 * always persist.
 */
export function updateSettings(
  shopId: string,
  patch: Partial<Pick<ShopSettings, "enabled" | "showSupporterName">>,
): ShopSettings {
  const row = settings.get(shopId) ?? addSettings(shopId);
  if (patch.enabled !== undefined) row.enabled = patch.enabled;
  if (patch.showSupporterName !== undefined) row.showSupporterName = patch.showSupporterName;
  return row;
}

/** Forget a shop's row (called when the platform app is disconnected). */
export function removeSettings(shopId: string): void {
  settings.delete(shopId);
}
