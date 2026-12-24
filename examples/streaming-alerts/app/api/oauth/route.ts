import { NextResponse } from "next/server";
import {
  apiUrlFromBase,
  createWebhook,
  deleteWebhook,
  exchangeToken,
  getCurrentShop,
} from "@/lib/fourthwall";
import { addSettings, getSettings } from "@/lib/store";

// This route reads/writes the in-memory store and must never be cached.
export const dynamic = "force-dynamic";

// Orders and donations trigger alerts. PLATFORM_APP_DISCONNECTED is how the app
// learns the creator uninstalled it (and how we forget their row).
const WEBHOOK_TYPES = ["ORDER_PLACED", "DONATION", "PLATFORM_APP_DISCONNECTED"];

/**
 * GET /api/oauth — the install callback.
 *
 * In an embed-first app, this runs once when the creator installs the platform
 * app (Fourthwall redirects here with ?code). We:
 *   1. exchange the code for an access token (the one place we read the secret),
 *   2. resolve the shop,
 *   3. start a new settings row with its own install ID,
 *   4. tear down any webhooks a prior install left (idempotent re-install),
 *   5. register one webhook for this install (keeping the token only this long),
 * then hand the browser to /installed. After this the creator manages the app
 * from Fourthwall's embedded settings page — there is no in-app connect button.
 */
export async function GET(request: Request): Promise<Response> {
  const appId = process.env.NEXT_PUBLIC_FOURTHWALL_APP_ID;
  const clientSecret = process.env.FOURTHWALL_APP_SECRET;
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  const fourthwallBaseUrl = process.env.NEXT_PUBLIC_FOURTHWALL_BASE_URL;

  const doneUrl = new URL("/installed", baseUrl ?? request.url);

  function fail(reason: string): Response {
    console.error(`[oauth] ${reason}`);
    doneUrl.searchParams.set("error", reason);
    return NextResponse.redirect(doneUrl);
  }

  if (!appId) return fail("missing_app_id");
  if (!clientSecret) return fail("missing_app_secret");
  if (!process.env.FOURTHWALL_APP_HMAC_KEY) return fail("missing_app_hmac_key");
  if (!baseUrl) return fail("missing_base_url");
  if (!fourthwallBaseUrl) return fail("missing_fourthwall_base_url");

  const code = new URL(request.url).searchParams.get("code");
  if (!code) return fail("missing_code");

  const apiUrl = apiUrlFromBase(fourthwallBaseUrl);

  try {
    // 1. Code → access token (the only place the app secret is read).
    const { accessToken } = await exchangeToken({
      appId,
      clientSecret,
      redirectUri: `${baseUrl}/oauth`,
      apiUrl,
      code,
    });

    // 2. Access token → shopId.
    const shop = await getCurrentShop({ apiUrl, accessToken });

    // 3. Store the row before registering. If two installs overlap, the row stored
    //    last stays, and it accepts events only from its own webhook.
    const previous = getSettings(shop.id);
    const row = addSettings(shop.id);

    // 4. Best-effort teardown of a previous install's subscriptions. If this
    //    fails, the receiver ignores what they send.
    if (previous) {
      await Promise.all(
        previous.webhookIds.map((id) =>
          deleteWebhook({ apiUrl, accessToken, id }).catch((error) => {
            console.error(`[oauth] failed to delete stale webhook ${id}:`, error);
          }),
        ),
      );
    }

    // 5. Register the receiver. The token is intentionally NOT stored — it has
    //    done its job, and the embedded settings page re-proves identity by HMAC,
    //    not by holding a token.
    const webhook = await createWebhook({
      apiUrl,
      accessToken,
      url: `${baseUrl}/api/webhooks/${row.installId}`,
      allowedTypes: WEBHOOK_TYPES,
    });
    row.webhookIds = [webhook.id];

    return NextResponse.redirect(doneUrl);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "install_failed");
  }
}
