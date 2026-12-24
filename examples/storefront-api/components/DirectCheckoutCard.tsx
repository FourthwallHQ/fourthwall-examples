"use client";

import { useState } from "react";
import { directCheckoutUrl, formatPrice, type Product, type Shop, type Variant } from "../lib/fourthwall";
import { isSoldOut, onlyVariant } from "../lib/variants";
import { VariantPicker } from "./VariantPicker";

/**
 * Like ProductCard, but there is no cart. Picking a variant opens Fourthwall's
 * cart-checkout endpoint in a new tab, sending the buyer straight to checkout.
 */
export function DirectCheckoutCard({ product, shop }: { product: Product; shop: Shop }) {
  const [picking, setPicking] = useState(false);

  const image = product.images[0];
  const price = product.variants[0]?.unitPrice;
  const soldOut = isSoldOut(product);

  function checkout(variant: Variant) {
    window.open(directCheckoutUrl(shop, variant.id), "_blank", "noopener,noreferrer");
    setPicking(false);
  }

  function onBuyClick() {
    const only = onlyVariant(product);
    if (only) checkout(only);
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
          aria-label={`Buy ${product.name} now`}
          onClick={onBuyClick}
          className="absolute bottom-3 right-3 flex size-10 items-center justify-center rounded-full bg-card text-foreground shadow-md transition hover:scale-105"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      )}

      <VariantPicker
        product={product}
        open={picking}
        purpose="to check out"
        onPick={checkout}
        onClose={() => setPicking(false)}
      />
    </div>
  );
}
