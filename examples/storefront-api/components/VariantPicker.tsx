"use client";

import { useState } from "react";
import type { Product, Variant } from "../lib/fourthwall";
import { colorName, isAvailable, isColorSizeGrid, sizeName, variantLabel } from "../lib/variants";

/**
 * Covers a product card to ask which variant to buy. `onPick` only ever gets the
 * variant named by the buttons the buyer clicked. A choice that doesn't exist or is out of
 * stock is crossed out and can't be clicked.
 */
export function VariantPicker({
  product,
  open,
  purpose = "",
  onPick,
  onClose,
}: {
  product: Product;
  open: boolean;
  /** Ends the prompt, as in "Select a size to check out". */
  purpose?: string;
  onPick: (variant: Variant) => void;
  onClose: () => void;
}) {
  const [pickedColor, setPickedColor] = useState<string>();
  if (!open) return null;

  const { variants } = product;
  const available = variants.filter((v) => isAvailable(product, v));

  // Start on a color with stock, and go back to one if the picked color sells out.
  const start = available.find((v) => colorName(v) === pickedColor) ?? available[0];
  const color = start && colorName(start);

  // Ask for a color and then a size when the two always lead to one variant.
  // Otherwise each variant gets its own button.
  const isGrid = isColorSizeGrid(product);
  const colors = isGrid ? [...new Set(variants.map(colorName))] : [];
  const sizes = [...new Set(variants.map(sizeName))];

  const options: { id: string; label: string; variant?: Variant }[] = isGrid
    ? sizes.map((size) => ({
        id: size,
        label: size,
        variant: available.find((v) => colorName(v) === color && sizeName(v) === size),
      }))
    : variants.map((v) => ({
        id: v.id,
        label: variantLabel(product, v),
        variant: isAvailable(product, v) ? v : undefined,
      }));

  let prompt = "Select an option";
  if (colors.length > 1) prompt = "Select a color and size";
  else if (options.every((o) => sizes.includes(o.label))) prompt = "Select a size";

  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-card/95 p-4 backdrop-blur-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-2 min-w-0 break-words text-sm font-semibold leading-tight">{product.name}</p>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* The padding keeps the ring around the selected color from being cut off. */}
      <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto p-1">
        <p className="text-xs font-medium text-muted-foreground">
          {prompt} {purpose}
        </p>
        {colors.length > 1 && (
          <div className="mb-3 mt-1.5 flex flex-wrap gap-1.5">
            {colors.map((name) => {
              const buyable = available.some((v) => colorName(v) === name);
              const swatch = variants.find((v) => colorName(v) === name)?.attributes.color?.swatch;
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={buyable ? name : `${name}, unavailable`}
                  aria-pressed={color === name}
                  disabled={!buyable}
                  onClick={() => setPickedColor(name)}
                  style={{ backgroundColor: swatch }}
                  className={`flex size-6 items-center rounded-full border transition disabled:cursor-not-allowed disabled:border-foreground disabled:opacity-40 ${
                    color === name ? "ring-2 ring-ring ring-offset-1" : "border-border"
                  }`}
                >
                  {!buyable && (
                    <span className="h-1 w-full -rotate-45 border-y border-foreground bg-card" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {options.map(({ id, label, variant }) => (
            <button
              key={id}
              type="button"
              aria-label={variant ? label : `${label}, unavailable`}
              disabled={!variant}
              onClick={() => variant && onPick(variant)}
              className="min-w-9 rounded-control border border-border px-2.5 py-1.5 text-sm font-medium transition enabled:hover:bg-foreground enabled:hover:text-background disabled:cursor-not-allowed disabled:line-through disabled:opacity-40"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
