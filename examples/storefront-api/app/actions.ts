"use server";

import { cartExists, checkoutUrl, createCart, getShop } from "../lib/fourthwall";

/**
 * Create a Fourthwall cart from the client cart and return its ID and the
 * hosted-checkout URL. The buyer is redirected there to complete payment and shipping.
 */
export async function startCheckout(
  items: { variantId: string; quantity: number }[],
): Promise<{ cartId: string; url: string }> {
  const [shop, cartId] = await Promise.all([getShop(), createCart(items)]);
  return { cartId, url: checkoutUrl(shop, cartId) };
}

/** Whether the buyer can still pay for this cart. */
export async function isCartOpen(cartId: string): Promise<boolean> {
  return cartExists(cartId);
}
