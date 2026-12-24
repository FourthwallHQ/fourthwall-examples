/**
 * Payload shaping.
 *
 * Turns a raw Fourthwall webhook event (ORDER_PLACED / DONATION) into the flat
 * `AlertPayload` the overlay renders. An event also holds the supporter's email
 * and can hold their name, address and phone number, and everything we publish
 * reaches the browser. So `toAlert` copies display fields one by one and never
 * passes the event on. Orders, tips and the test alert all go through it.
 */

import type { ShopSettings } from "./store";

export interface AlertPayload {
  kind: "order" | "tip";
  /** The supporter's username, or "A supporter". */
  name: string;
  /** Formatted amount, e.g. "$42.00". */
  amount: string;
  /** Product name (order) or "sent a tip" (tip). */
  detail: string;
  /** The supporter's message, only while the creator shows messages. */
  message?: string;
  /** Order primary image. Absent → overlay renders an initials chip. */
  image?: string;
}

/** Raw money shape carried by both event types. */
interface Money {
  value: number;
  currency: string;
}

/** The fields we read. Don't add the email, or a billing or shipping name. */
export interface AlertEvent {
  type: string;
  data: {
    username?: string | null;
    message?: string | null;
    amounts: { total: Money };
    /** Orders only. */
    offers?: Array<{ name: string; primaryImage?: { url: string } | null }>;
  };
}

/** Format a money value as a currency string; tolerant of odd currencies. */
function formatAmount({ value, currency }: Money): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

/** Build the alert for an event, or null for event types we don't render. */
export function toAlert(
  event: AlertEvent,
  { showNames, showMessages }: Pick<ShopSettings, "showNames" | "showMessages">,
): AlertPayload | null {
  if (event.type !== "ORDER_PLACED" && event.type !== "DONATION") return null;
  const { username, message, amounts, offers = [] } = event.data;
  const isOrder = event.type === "ORDER_PLACED";
  const product = offers[0]?.name ?? "an order";

  return {
    kind: isOrder ? "order" : "tip",
    name: (showNames && username?.trim()) || "A supporter",
    amount: formatAmount(amounts.total),
    detail: !isOrder
      ? "sent a tip"
      : offers.length > 1
        ? `${product} +${offers.length - 1} more`
        : product,
    message: (showMessages && message?.trim()) || undefined,
    image: offers[0]?.primaryImage?.url,
  };
}

/** A made-up order for the settings preview and the test alert. */
export const SAMPLE_EVENT: AlertEvent = {
  type: "ORDER_PLACED",
  data: {
    username: "test_supporter",
    message: "Love the stream!",
    amounts: { total: { value: 42, currency: "USD" } },
    offers: [{ name: "Tour Tee" }],
  },
};
