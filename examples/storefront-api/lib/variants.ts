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

/** A name the way the page shows it: HTML runs spaces together, so "One  Size" reads "One Size". */
function shown(name = ""): string {
  return name.trim().replace(/\s+/g, " ");
}

/** The variant's color as shown, or empty when it has none. */
export function colorName({ attributes }: Variant): string {
  return shown(attributes.color?.name);
}

/** The variant's size as shown, or empty when it has none. */
export function sizeName({ attributes }: Variant): string {
  return shown(attributes.size?.name);
}

/** The variant to use without asking: the product has just this one, and no size to point out. */
export function onlyVariant({ variants }: Product): Variant | undefined {
  return variants.length === 1 && !sizeName(variants[0]) ? variants[0] : undefined;
}

/** "Black · S", or empty when the variant has neither a color nor a size. */
function colorAndSize(variant: Variant): string {
  return [colorName(variant), sizeName(variant)].filter(Boolean).join(" · ");
}

/** "Black · S", or the variant's name, or both when another variant could read the same. */
export function variantLabel({ variants }: Product, variant: Variant): string {
  const short = (v: Variant) => colorAndSize(v) || shown(v.name);
  const full = (v: Variant) => [colorAndSize(v), shown(v.name)].filter(Boolean).join(" · ");
  const label = short(variant);
  const isUnique = variants.every(
    (v) => v.id === variant.id || (short(v) !== label && full(v) !== label),
  );
  return isUnique ? label : full(variant);
}

/** Whether picking a color and then a size always leads to exactly one variant or none. */
export function isColorSizeGrid({ variants }: Product): boolean {
  return (
    variants.every((v) => colorName(v) && sizeName(v)) &&
    new Set(variants.map(colorAndSize)).size === variants.length
  );
}
