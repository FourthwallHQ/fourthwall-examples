"use client";

import { useCart } from "./cart";
import { startCheckout } from "../app/actions";

/** Turns the client cart into a Fourthwall cart and sends the buyer to checkout. */
export function useCheckout() {
  const { lines, checkoutState, setCheckoutState } = useCart();

  async function checkout() {
    if (lines.length === 0) return;
    setCheckoutState({ loading: true });
    try {
      const result = await startCheckout(
        lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      );
      if ("url" in result) window.location.href = result.url;
      else setCheckoutState({ loading: false, error: result.error });
    } catch (err) {
      console.error(err);
      setCheckoutState({ loading: false, error: "Checkout didn't open. Please try again." });
    }
  }

  return { checkout, ...checkoutState };
}
