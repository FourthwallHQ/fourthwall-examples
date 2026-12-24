import { NextRequest } from "next/server";
import { getVerifiedSettings } from "@/lib/embeddedSettings";
import { getSettings, overlayUrl, updateSettings, type ShopSettings } from "@/lib/store";

// Reads/writes the in-memory store from signed requests; never cache.
export const dynamic = "force-dynamic";

const TOGGLES = ["enabled", "showNames", "showMessages"] as const;

/** What the settings page needs. The install ID and webhook ids stay on the server. */
function toDTO(row: ShopSettings) {
  const { enabled, showNames, showMessages } = row;
  return { enabled, showNames, showMessages, overlayUrl: overlayUrl(row) };
}

/** GET /api/settings — the verified shop's current settings. */
export async function GET(request: NextRequest): Promise<Response> {
  const auth = getVerifiedSettings(request);
  if ("response" in auth) return auth.response;

  return Response.json(toDTO(auth.row));
}

/**
 * PATCH /api/settings — flip the verified shop's toggles.
 *
 * Every field is optional and validated as a boolean. `enabled` is the master
 * kill switch the receiver checks; `showNames` and `showMessages` are applied on
 * the server, so a hidden name or message never reaches the overlay.
 */
export async function PATCH(request: NextRequest): Promise<Response> {
  const auth = getVerifiedSettings(request);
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
  // A re-install while the body was arriving has started a new row.
  if (getSettings(auth.row.shopId) !== auth.row) {
    return Response.json({ error: "reinstalled" }, { status: 409 });
  }
  updateSettings(auth.row, body);

  return Response.json(toDTO(auth.row));
}
