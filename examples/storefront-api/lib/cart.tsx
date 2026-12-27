"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { Money, Product } from "./fourthwall";
import { isAvailable, maxQuantity, variantLabel } from "./variants";

export interface CartLine {
  variantId: string;
  productId: string;
  name: string;
  variantName: string;
  image?: string;
  price: Money;
  quantity: number;
  /** The quantity can't go above this: what was in stock when the page loaded. */
  max: number;
}

/** All that is saved, because names, prices and stock can change before the next load. */
type CartItem = Pick<CartLine, "variantId" | "quantity">;

/** Shared, because the cart has two checkout buttons. */
interface CheckoutState {
  loading: boolean;
  /** The cart that checkout last failed for. */
  failed?: CartLine[];
}

interface CartContextValue {
  lines: CartLine[];
  count: number;
  subtotal: Money;
  open: boolean;
  setOpen: (open: boolean) => void;
  add: (variantId: string, quantity?: number) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  checkoutState: CheckoutState;
  setCheckoutState: (state: CheckoutState) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

/** Fill in the items from the loaded products. Leave out what's gone or sold out. */
function toLines(items: CartItem[], products: Product[]): CartLine[] {
  return items.flatMap(({ variantId, quantity }) => {
    const product = products.find((p) => p.variants.some((v) => v.id === variantId));
    const variant = product?.variants.find((v) => v.id === variantId);
    if (!product || !variant || !isAvailable(product, variant) || !(quantity > 0)) return [];
    const image = product.images[0];
    const max = maxQuantity(variant);
    return {
      variantId,
      productId: product.id,
      name: product.name,
      variantName: variantLabel(product, variant),
      image: image?.transformedUrl || image?.url,
      price: variant.unitPrice,
      quantity: Math.min(quantity, max),
      max,
    };
  });
}

const STORAGE_KEY = "fourthwall-cart";

/** Keep the cart for a reload of this browser tab, unless storage is blocked or full. */
export function saveCart(items: CartItem[]) {
  try {
    sessionStorage.removeItem(STORAGE_KEY); // An old cart can't come back if the next line fails.
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items, ["variantId", "quantity"]));
  } catch {}
}

function readCart(products: Product[]): CartLine[] {
  try {
    return toLines(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]"), products);
  } catch {
    return [];
  }
}

const NOT_LOADED: CartLine[] = [];

export function CartProvider(props: { products: Product[]; children: React.ReactNode }) {
  const { products, children } = props;
  const [lines, setLines] = useState(NOT_LOADED);
  const [open, setOpen] = useState(false);
  const [checkoutState, setCheckoutState] = useState<CheckoutState>({ loading: false });

  // The server renders an empty cart, so the saved one needs a second render, before any click.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useLayoutEffect(() => setLines(readCart(products)), [products]);
  useEffect(() => {
    if (lines !== NOT_LOADED) saveCart(lines);
  }, [lines]);

  const value = useMemo<CartContextValue>(() => {
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const subtotal: Money = {
      value: lines.reduce((sum, l) => sum + l.price.value * l.quantity, 0),
      currency: lines[0]?.price.currency ?? "USD",
    };

    return {
      lines,
      count,
      subtotal,
      open,
      setOpen,
      add: (variantId, quantity = 1) =>
        setLines((prev) => {
          const existing = prev.find((l) => l.variantId === variantId);
          if (existing) {
            return prev.map((l) =>
              l.variantId === variantId
                ? { ...l, quantity: Math.min(l.quantity + quantity, l.max) }
                : l,
            );
          }
          return [...prev, ...toLines([{ variantId, quantity }], products)];
        }),
      setQuantity: (variantId, quantity) =>
        setLines((prev) =>
          quantity <= 0
            ? prev.filter((l) => l.variantId !== variantId)
            : prev.map((l) =>
                l.variantId === variantId ? { ...l, quantity: Math.min(quantity, l.max) } : l,
              ),
        ),
      remove: (variantId) => setLines((prev) => prev.filter((l) => l.variantId !== variantId)),
      clear: () => setLines([]),
      checkoutState,
      setCheckoutState,
    };
  }, [lines, products, open, checkoutState]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
