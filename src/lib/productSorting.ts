type VariantWithStock = {
  size: string;
  stock: number;
};

type ProductWithSortableVariants = {
  variants: VariantWithStock[];
};

function getAvailableSizesCount(product: ProductWithSortableVariants): number {
  return new Set(
    product.variants
      .filter((variant) => Number(variant.stock || 0) > 0)
      .map((variant) => variant.size.trim())
      .filter(Boolean),
  ).size;
}

function getTotalStock(product: ProductWithSortableVariants): number {
  return product.variants.reduce(
    (sum, variant) => sum + Math.max(0, Number(variant.stock || 0)),
    0,
  );
}

/**
 * Dynamically ranks products by number of distinct in-stock sizes (descending),
 * then by total available stock (descending), preserving original order for ties.
 */
export function sortProductsByAvailableSizes<T extends ProductWithSortableVariants>(
  products: T[],
): T[] {
  return [...products].sort((a, b) => {
    const sizeDiff = getAvailableSizesCount(b) - getAvailableSizesCount(a);
    if (sizeDiff !== 0) return sizeDiff;

    const stockDiff = getTotalStock(b) - getTotalStock(a);
    if (stockDiff !== 0) return stockDiff;

    return 0;
  });
}
