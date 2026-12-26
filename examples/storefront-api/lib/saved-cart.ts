import { isCartOpen } from "../app/actions";

export const ITEMS_KEY = "fourthwall-cart";
const CHECKOUT_KEY = "fourthwall-checkout-cart-id";

export interface CartItem {
  variantId: string;
  quantity: number;
}

// localStorage throws when it's blocked or full. The cart then works, but a reload empties it.

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Don't leave an older cart behind.
    try {
      localStorage.removeItem(ITEMS_KEY);
      localStorage.removeItem(CHECKOUT_KEY);
    } catch {}
  }
}

/** Save only what the buyer chose: names, prices and stock may have changed by the next visit. */
export function saveItems(items: CartItem[]) {
  save(ITEMS_KEY, JSON.stringify(items.map(({ variantId, quantity }) => ({ variantId, quantity }))));
}

/** The saved items, or undefined when there are none or they can't be read. */
export function readItems(): CartItem[] | undefined {
  try {
    const items: CartItem[] = JSON.parse(localStorage.getItem(ITEMS_KEY) ?? "");
    return items.filter(({ quantity }) => Number.isInteger(quantity) && quantity > 0);
  } catch {}
}

/** Remember which Fourthwall cart the buyer is about to pay for. */
export function saveCheckout(cartId: string) {
  save(CHECKOUT_KEY, cartId);
}

/** Empty the saved cart if the one that was sent to checkout is gone: paid for, or expired. */
export async function forgetPaidCart() {
  try {
    const cartId = localStorage.getItem(CHECKOUT_KEY);
    if (!cartId || (await isCartOpen(cartId))) return;
    // Another tab may have emptied it by now, and have a new cart.
    if (localStorage.getItem(CHECKOUT_KEY) !== cartId) return;
    localStorage.setItem(ITEMS_KEY, "[]");
    localStorage.removeItem(CHECKOUT_KEY);
  } catch {
    // No clear answer, so keep the cart.
  }
}
