"use server";

import { checkoutUrl, createCart, getShop } from "../lib/fourthwall";

/**
 * Create a Fourthwall cart from the client cart and return the hosted-checkout
 * URL. The buyer is redirected there to complete payment and shipping.
 * When there isn't enough stock, return a message for the buyer instead.
 */
export async function startCheckout(
  items: { variantId: string; quantity: number }[],
): Promise<{ url: string } | { error: string }> {
  try {
    const [shop, cartId] = await Promise.all([getShop(), createCart(items)]);
    return { url: checkoutUrl(shop, cartId) };
  } catch (err) {
    // A production build hides the text of thrown errors from the browser, so return this one.
    if (String(err).includes("CART_QUANTITY_TOO_HIGH")) {
      return {
        error: "Checkout didn't open: not enough stock. Lower a quantity or remove an item.",
      };
    }
    throw err;
  }
}
