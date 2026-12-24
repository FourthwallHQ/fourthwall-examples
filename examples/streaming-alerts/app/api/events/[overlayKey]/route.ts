import { subscribe } from "@/lib/channel";
import { getSettingsByOverlayKey } from "@/lib/store";

export const dynamic = "force-dynamic";
// SSE must stream from the Node runtime, not be statically optimized.
export const runtime = "nodejs";

/**
 * GET /api/events/:overlayKey — the SSE push transport.
 *
 * An unknown or replaced key gets 404 and no stream.
 *
 * Opens a `text/event-stream`, registers a listener on the key's in-memory
 * channel, and writes one `data: {AlertPayload}\n\n` line per published event.
 * When the browser source disconnects, the request signal aborts and we
 * unsubscribe + close — so a closed overlay leaks no listener.
 *
 * One-way and auto-reconnecting (the browser's EventSource handles reconnect);
 * we never replay events missed while disconnected.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ overlayKey: string }> },
): Promise<Response> {
  const { overlayKey } = await params;
  if (!getSettingsByOverlayKey(overlayKey)) {
    return Response.json({ error: "unknown_overlay_key" }, { status: 404 });
  }
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      // Reconnect 5 seconds after a drop. Sending this now also flushes the headers.
      send("retry: 5000\n\n");

      const unsubscribe = subscribe(overlayKey, (payload) => {
        send(`data: ${JSON.stringify(payload)}\n\n`);
      });

      // Comment heartbeat keeps intermediaries from idling the connection shut.
      const heartbeat = setInterval(() => send(": ping\n\n"), 25_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener("abort", cleanup);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
