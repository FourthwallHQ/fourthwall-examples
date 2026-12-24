import type { Product, Variant } from "./fourthwall";

/** Whether the loaded data says a buyer can get this variant: not sold out, and stock left. */
export function isAvailable(product: Product, { stock }: Variant): boolean {
  return (
    product.state.type !== "SOLD_OUT" && (stock.type === "UNLIMITED" || (stock.inStock ?? 0) > 0)
  );
}

export function isSoldOut(product: Product): boolean {
  return !product.variants.some((v) => isAvailable(product, v));
}

/** The variant to use without asking: the product has just this one, and no size to point out. */
export function onlyVariant({ variants }: Product): Variant | undefined {
  return variants.length === 1 && !variants[0].attributes.size ? variants[0] : undefined;
}

/** "Black · S", or empty when the variant has neither a color nor a size. */
function colorAndSize({ attributes }: Variant): string {
  return [attributes.color?.name, attributes.size?.name].filter(Boolean).join(" · ");
}

/** Color and size, plus the variant's name when those don't tell it apart from the others. */
export function variantLabel({ variants }: Product, variant: Variant): string {
  const label = colorAndSize(variant);
  const shared = variants.some((v) => v.id !== variant.id && colorAndSize(v) === label);
  return label && !shared ? label : [label, variant.name].filter(Boolean).join(" · ");
}

/** Whether picking a color and then a size always leads to exactly one variant or none. */
export function isColorSizeGrid({ variants }: Product): boolean {
  return (
    variants.every((v) => v.attributes.color && v.attributes.size) &&
    new Set(variants.map(colorAndSize)).size === variants.length
  );
}
