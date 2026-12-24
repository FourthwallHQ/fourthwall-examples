import { formatPrice, type Product, type Variant } from "./fourthwall";

/** How many of this variant a buyer can put in the cart. */
export function maxQuantity({ stock }: Variant): number {
  return stock.type === "UNLIMITED" ? Infinity : (stock.inStock ?? 0);
}

/** Whether the loaded data says a buyer can get this variant: not sold out, and stock left. */
export function isAvailable(product: Product, variant: Variant): boolean {
  return product.state.type !== "SOLD_OUT" && maxQuantity(variant) > 0;
}

export function isSoldOut(product: Product): boolean {
  return !product.variants.some((v) => isAvailable(product, v));
}

/** "$20.00", or "From $20.00" when the variants a buyer can choose have different prices. */
export function priceLabel(product: Product): string {
  const available = product.variants.filter((v) => isAvailable(product, v));
  const prices = (available.length ? available : product.variants).map((v) => v.unitPrice);
  prices.sort((a, b) => a.value - b.value);
  const from = prices[0].value < prices[prices.length - 1].value ? "From " : "";
  return from + formatPrice(prices[0]);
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

/** "Black · S", or the variant's name. Both for every variant when two would read the same. */
export function variantLabel({ variants }: Product, variant: Variant): string {
  const short = (v: Variant) => colorAndSize(v) || shown(v.name);
  if (new Set(variants.map(short)).size === variants.length) return short(variant);
  return [colorAndSize(variant), shown(variant.name)].filter(Boolean).join(" · ");
}

/** Whether picking a color and then a size always leads to exactly one variant or none. */
export function isColorSizeGrid({ variants }: Product): boolean {
  return (
    variants.every((v) => colorName(v) && sizeName(v)) &&
    new Set(variants.map(colorAndSize)).size === variants.length
  );
}
