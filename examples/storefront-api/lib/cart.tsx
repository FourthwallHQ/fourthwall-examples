"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Money, Product } from "./fourthwall";
import { forgetPaidCart, ITEMS_KEY, readItems, saveItems, type CartItem } from "./saved-cart";
import { isAvailable, maxQuantity, variantLabel } from "./variants";

export interface CartLine extends CartItem {
  productId: string;
  name: string;
  variantName: string;
  image?: string;
  price: Money;
  /** The quantity can't go above this: what was in stock when the page loaded. */
  max: number;
}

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

function addItem(items: CartItem[], { variantId, quantity }: CartItem): CartItem[] {
  const existing = items.find((i) => i.variantId === variantId);
  if (!existing) return [...items, { variantId, quantity }];
  return items.map((i) => (i === existing ? { ...i, quantity: i.quantity + quantity } : i));
}

/** Fill in the items from the loaded products. Leave out what's gone or sold out. */
function toLines(items: CartItem[], products: Product[]): CartLine[] {
  return items.flatMap(({ variantId, quantity }) => {
    const product = products.find((p) => p.variants.some((v) => v.id === variantId));
    const variant = product?.variants.find((v) => v.id === variantId);
    if (!product || !variant || !isAvailable(product, variant)) return [];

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

export function CartProvider({
  products,
  children,
}: {
  products: Product[];
  children: React.ReactNode;
}) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [restored, setRestored] = useState(false);
  const [open, setOpen] = useState(false);
  const [checkoutState, setCheckoutState] = useState<CheckoutState>({ loading: false });
  const lines = useMemo(() => toLines(items, products), [items, products]);

  useEffect(() => {
    let mounted = true;

    async function restore() {
      // Show the saved cart only once it's known that it hasn't been paid for.
      setCheckoutState({ loading: true });
      await forgetPaidCart();
      if (!mounted) return;
      const saved = readItems() ?? [];
      // The buyer may have added something in the meantime.
      setItems((added) => [...saved, ...added].reduce(addItem, []));
      setRestored(true);
      setCheckoutState({ loading: false });
    }

    /** The back button can bring this page back as it was: still loading, with an old cart. */
    async function onPageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      await restoring;
      setCheckoutState({ loading: true });
      await forgetPaidCart();
      setItems((current) => readItems() ?? current);
      setCheckoutState({ loading: false });
    }

    const restoring = restore();
    window.addEventListener("pageshow", onPageShow);
    return () => {
      mounted = false;
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  useEffect(() => {
    if (restored) saveItems(items);
  }, [items, restored]);

  useEffect(() => {
    if (!restored) return;
    /** Another tab changed the cart. */
    function onStorage(event: StorageEvent) {
      if (event.key === ITEMS_KEY) setItems(readItems() ?? []);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [restored]);

  const value = useMemo<CartContextValue>(() => {
    // Through toLines, so that no more is saved than there is in stock.
    const change = (next: CartItem[]) => setItems(toLines(next, products));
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
      add: (variantId, quantity = 1) => change(addItem(lines, { variantId, quantity })),
      setQuantity: (variantId, quantity) =>
        change(
          lines
            .map((l) => (l.variantId === variantId ? { ...l, quantity } : l))
            .filter((l) => l.quantity > 0),
        ),
      remove: (variantId) => setItems(lines.filter((l) => l.variantId !== variantId)),
      clear: () => setItems([]),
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
