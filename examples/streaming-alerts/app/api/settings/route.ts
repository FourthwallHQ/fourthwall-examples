import { NextRequest } from "next/server";
import { getVerifiedShopId } from "@/lib/embeddedSettings";
import { getSettings, updateSettings } from "@/lib/store";

// Reads/writes the in-memory store from signed requests; never cache.
export const dynamic = "force-dynamic";

const TOGGLES = ["enabled", "showNames", "showMessages"] as const;

interface SettingsDTO {
  installed: boolean;
  enabled: boolean;
  showNames: boolean;
  showMessages: boolean;
  shopId: string;
  overlayUrl: string;
}

function overlayUrl(shopId: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "";
  return `${base}/overlay/${shopId}`;
}

/**
 * GET /api/settings — the verified shop's current settings.
 *
 * `installed` is false when there's no row yet (the page can render in a preview
 * state before the app is installed against this shop). Defaults mirror a fresh
 * install: enabled, names and messages hidden.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const auth = getVerifiedShopId(request);
  if ("response" in auth) return auth.response;

  const row = getSettings(auth.shopId);
  const dto: SettingsDTO = {
    installed: !!row,
    enabled: row?.enabled ?? true,
    showNames: row?.showNames ?? false,
    showMessages: row?.showMessages ?? false,
    shopId: auth.shopId,
    overlayUrl: overlayUrl(auth.shopId),
  };
  return Response.json(dto);
}

/**
 * PATCH /api/settings — flip the verified shop's toggles.
 *
 * Every field is optional and validated as a boolean. `enabled` is the master
 * kill switch the receiver checks; `showNames` and `showMessages` are applied on
 * the server, so a hidden name or message never reaches the overlay.
 */
export async function PATCH(request: NextRequest): Promise<Response> {
  const auth = getVerifiedShopId(request);
  if ("response" in auth) return auth.response;

  let body: Partial<Record<(typeof TOGGLES)[number], boolean>>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  for (const name of TOGGLES) {
    if (body[name] !== undefined && typeof body[name] !== "boolean") {
      return Response.json({ error: `${name} must be a boolean` }, { status: 400 });
    }
  }
  const updated = updateSettings(auth.shopId, body);

  const dto: SettingsDTO = {
    installed: true,
    enabled: updated.enabled,
    showNames: updated.showNames,
    showMessages: updated.showMessages,
    shopId: auth.shopId,
    overlayUrl: overlayUrl(auth.shopId),
  };
  return Response.json(dto);
}
