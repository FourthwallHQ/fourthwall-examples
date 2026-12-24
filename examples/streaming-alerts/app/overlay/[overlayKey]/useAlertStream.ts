import { useEffect, useState } from "react";
import type { AlertPayload } from "@/lib/alert";

/**
 * Subscribes the overlay to its key's SSE channel.
 *
 * Opens an `EventSource` to /api/events/:overlayKey and calls `onAlert` for each
 * parsed payload. We lean on the browser's built-in EventSource reconnect —
 * and deliberately do NOT replay events missed while disconnected.
 *
 * `onAlert` must be referentially stable (the overlay wraps it in a
 * functional-update callback) so the effect doesn't tear the connection down
 * and reopen on every render.
 */
export function useAlertStream(overlayKey: string, onAlert: (payload: AlertPayload) => void): void {
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let retry: ReturnType<typeof setTimeout>;
    const source = new EventSource(`/api/events/${overlayKey}`);

    source.onmessage = (event) => {
      try {
        onAlert(JSON.parse(event.data) as AlertPayload);
      } catch {
        // Ignore non-JSON frames (e.g. the ": ping" heartbeat comments).
      }
    };

    // EventSource reconnects after a dropped connection but gives up after an HTTP
    // error, such as a 502 during a deploy. Open a new one then.
    source.onerror = () => {
      if (source.readyState !== EventSource.CLOSED) return;
      retry = setTimeout(() => setAttempt((n) => n + 1), 5000);
    };

    return () => {
      clearTimeout(retry);
      source.close();
    };
  }, [overlayKey, onAlert, attempt]);
}
