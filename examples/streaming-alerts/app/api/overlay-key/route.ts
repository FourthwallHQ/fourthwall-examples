import { NextRequest } from "next/server";
import { getVerifiedSettings } from "@/lib/embeddedSettings";
import { overlayUrl, replaceOverlayKey } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * POST /api/overlay-key — replace the verified shop's overlay key.
 *
 * Alerts go only to the new key from here on, so the old URL stops receiving
 * them, even in a page that is already open.
 */
export async function POST(request: NextRequest): Promise<Response> {
  const auth = getVerifiedSettings(request);
  if ("response" in auth) return auth.response;

  replaceOverlayKey(auth.row);
  return Response.json({ overlayUrl: overlayUrl(auth.row) });
}
