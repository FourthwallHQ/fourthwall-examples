"use client";

import { Button } from "@fourthwall-examples/ui";
import { useCart } from "../lib/cart";
import { useCheckout } from "../lib/checkout";
import { formatPrice } from "../lib/fourthwall";

export function CheckoutBar() {
  const { count, subtotal } = useCart();
  const { checkout, loading, error } = useCheckout();

  // Always there, so the page doesn't jump when a saved cart loads.
  return (
    <>
      <Button
        appearance="primary"
        size="large"
        fullWidth
        loading={loading}
        disabled={count === 0}
        onClick={checkout}
      >
        {count === 0 ? "Checkout" : `Checkout · ${formatPrice(subtotal)}`}
      </Button>
      {error && <p role="alert" className="text-center text-sm text-text-critical">{error}</p>}
    </>
  );
}
