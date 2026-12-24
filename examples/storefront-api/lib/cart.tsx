"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { Money } from "./fourthwall";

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

interface CheckoutState {
  loading: boolean;
  error?: string;
}

interface CartContextValue {
  lines: CartLine[];
  count: number;
  subtotal: Money;
  open: boolean;
  setOpen: (open: boolean) => void;
  add: (line: Omit<CartLine, "quantity">, quantity?: number) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  remove: (variantId: string) => void;
  clear: () => void;
  /** Shared, because the cart has two checkout buttons. */
  checkoutState: CheckoutState;
  setCheckoutState: (state: CheckoutState) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [open, setOpen] = useState(false);
  const [checkoutState, setCheckoutState] = useState<CheckoutState>({ loading: false });

  const value = useMemo<CartContextValue>(() => {
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const subtotal: Money = {
      value: lines.reduce((sum, l) => sum + l.price.value * l.quantity, 0),
      currency: lines[0]?.price.currency ?? "USD",
    };

    const changeLines = (change: (prev: CartLine[]) => CartLine[]) => {
      setLines(change);
      // An earlier message may no longer be true for the new cart.
      setCheckoutState((prev) => ({ loading: prev.loading }));
    };

    return {
      lines,
      count,
      subtotal,
      open,
      setOpen,
      add: (line, quantity = 1) =>
        changeLines((prev) => {
          const existing = prev.find((l) => l.variantId === line.variantId);
          const total = Math.min((existing?.quantity ?? 0) + quantity, line.max);
          if (existing) {
            return prev.map((l) => (l.variantId === line.variantId ? { ...l, quantity: total } : l));
          }
          return [...prev, { ...line, quantity: total }];
        }),
      setQuantity: (variantId, quantity) =>
        changeLines((prev) =>
          quantity <= 0
            ? prev.filter((l) => l.variantId !== variantId)
            : prev.map((l) =>
                l.variantId === variantId ? { ...l, quantity: Math.min(quantity, l.max) } : l,
              ),
        ),
      remove: (variantId) => changeLines((prev) => prev.filter((l) => l.variantId !== variantId)),
      clear: () => changeLines(() => []),
      checkoutState,
      setCheckoutState,
    };
  }, [lines, open, checkoutState]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
