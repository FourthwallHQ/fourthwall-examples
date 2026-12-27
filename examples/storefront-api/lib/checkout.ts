"use client";

import { saveCart, useCart } from "./cart";
import { startCheckout } from "../app/actions";

/** Turns the client cart into a Fourthwall cart and sends the buyer to checkout. */
export function useCheckout() {
  const { lines, checkoutState, setCheckoutState } = useCart();
  // The message is about the cart that was sent, so it goes away when the cart changes.
  const error =
    checkoutState.failed === lines &&
    "Checkout didn't open. Try again, or lower a quantity: there may not be enough stock.";

  async function checkout() {
    if (lines.length === 0) return;
    setCheckoutState({ loading: true });
    try {
      const url = await startCheckout(
        lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      );
      // Don't bring back a cart that may have been paid for.
      saveCart([]);
      // Load until the page is left, but no longer: the back button can bring it back as it was.
      window.addEventListener("pagehide", () => setCheckoutState({ loading: false }), { once: true });
      window.location.href = url;
    } catch (err) {
      console.error(err);
      setCheckoutState({ loading: false, failed: lines });
    }
  }

  return { checkout, loading: checkoutState.loading, error };
}
