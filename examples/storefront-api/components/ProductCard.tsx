"use client";

import { useState } from "react";
import { formatPrice, type Product, type Variant } from "../lib/fourthwall";
import { useCart } from "../lib/cart";
import { isSoldOut, onlyVariant, variantLabel } from "../lib/variants";
import { VariantPicker } from "./VariantPicker";

export function ProductCard({ product }: { product: Product }) {
  const { add, lines } = useCart();
  const [picking, setPicking] = useState(false);

  const qtyInCart = lines
    .filter((l) => l.productId === product.id)
    .reduce((n, l) => n + l.quantity, 0);

  const image = product.images[0];
  const price = product.variants[0]?.unitPrice;
  const soldOut = isSoldOut(product);

  function commit(variant: Variant) {
    add({
      variantId: variant.id,
      productId: product.id,
      name: product.name,
      variantName: variantLabel(product, variant),
      image: image?.transformedUrl || image?.url,
      price: variant.unitPrice,
    });
    setPicking(false);
  }

  function onAddClick() {
    // Nothing to choose — add the only variant straight away.
    const only = onlyVariant(product);
    if (only) commit(only);
    else setPicking(true);
  }

  return (
    <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-muted shadow-sm">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image.transformedUrl || image.url}
          alt={product.name}
          className="size-full object-cover"
        />
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-4 pr-14 pt-10">
        <p className="text-lg font-bold leading-tight text-white">{product.name}</p>
        {price && <p className="mt-0.5 text-sm font-medium text-white/80">{formatPrice(price)}</p>}
        {soldOut && <p className="mt-0.5 text-sm font-medium text-white/80">Sold out</p>}
      </div>

      {!soldOut && (
        <button
          type="button"
          aria-label={
            qtyInCart > 0 ? `${product.name} (${qtyInCart} in cart) — add more` : `Add ${product.name} to cart`
          }
          onClick={onAddClick}
          className="absolute bottom-3 right-3 flex size-10 items-center justify-center rounded-full bg-card text-foreground shadow-md transition hover:scale-105"
        >
          {qtyInCart > 0 ? (
            <span className="text-sm font-bold">{qtyInCart}</span>
          ) : (
            <svg viewBox="0 0 24 24" className="size-5" fill="none">
              <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
        </button>
      )}

      <VariantPicker
        product={product}
        open={picking}
        onPick={commit}
        onClose={() => setPicking(false)}
      />
    </div>
  );
}
