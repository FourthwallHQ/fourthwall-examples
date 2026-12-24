/**
 * Embedded-settings request auth — the server gate every settings API route
 * shares.
 *
 * Fourthwall loads this app's settings page (and the calls it makes) carrying
 * `shop_id`, `hmac`, and `timestamp` query params signed with the app's
 * HMAC key. `getVerifiedSettings` pulls those three out of a request, HMAC-verifies
 * them, and hands back the trusted shop's row — or a ready-to-return error
 * Response. There is no other login: the signature *is* the auth.
 */

import { NextRequest } from "next/server";
import { verifyEmbeddedSettings } from "./hmac";
import { getSettings, type ShopSettings } from "./store";

type Verified = { row: ShopSettings } | { response: Response };

export function getVerifiedSettings(request: NextRequest): Verified {
  // A missing or repeated parameter counts as not signed.
  const [shopId, hmac, timestamp] = ["shop_id", "hmac", "timestamp"].map((name) => {
    const values = request.nextUrl.searchParams.getAll(name);
    return values.length === 1 ? values[0] : null;
  });

  const appId = process.env.NEXT_PUBLIC_FOURTHWALL_APP_ID;
  const secret = process.env.FOURTHWALL_APP_HMAC_KEY;

  if (!appId || !secret) {
    return {
      response: Response.json(
        { error: "server_not_configured" },
        { status: 500 },
      ),
    };
  }

  if (!shopId || !hmac || !timestamp) {
    return {
      response: Response.json(
        { error: "missing_embedded_settings_auth" },
        { status: 400 },
      ),
    };
  }

  if (!verifyEmbeddedSettings({ shopId, appId, timestamp, hmac, secret })) {
    return {
      response: Response.json({ error: "invalid_signature" }, { status: 401 }),
    };
  }

  // Never create a row here: an uninstalled shop would get an overlay again.
  const row = getSettings(shopId);
  if (!row) {
    return { response: Response.json({ error: "not_installed" }, { status: 404 }) };
  }

  return { row };
}
