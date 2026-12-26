"use client";

import { useCart } from "./cart";
import { saveCheckout } from "./saved-cart";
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
      const { cartId, url } = await startCheckout(
        lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      );
      saveCheckout(cartId);
      window.location.href = url;
    } catch (err) {
      console.error(err);
      setCheckoutState({ loading: false, failed: lines });
    }
  }

  return { checkout, loading: checkoutState.loading, error };
}
