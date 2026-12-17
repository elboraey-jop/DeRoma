import { cache } from "react";
import { unstable_cache } from "next/cache";
import prisma from "@/lib/prisma";
import { ProductWithVariants } from "@/components/ProductCard";
import {
  CATALOG_PRODUCT_IDS,
  CATALOG_PRODUCTS,
  CatalogProduct,
} from "@/lib/productCatalog";
import { getProductPath, slugifyProductName } from "@/lib/productSlug";
import { sortProductsByAvailableSizes } from "@/lib/productSorting";

function buildVariants(product: CatalogProduct) {
  return product.sizes.map((size, index) => ({
    id: `${product.id}-${size}`,
    productId: product.id,
    size,
    stock: index % 3 === 0 ? 0 : Math.max(product.stock - (index % 2), 1),
  }));
}

function toProductWithVariants(product: CatalogProduct): ProductWithVariants {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    category: product.category,
    subcategory: product.subcategory,
    images: [product.image],
    brand: product.brand,
    sku: `DR-${product.id.toUpperCase()}`,
    color: product.color,
    variants: buildVariants(product),
    rating: product.rating,
    reviewsCount: product.reviewsCount,
  };
}

function enrichCatalogProduct(
  product: ProductWithVariants,
): ProductWithVariants {
  const catalogProduct = CATALOG_PRODUCTS.find(
    (item) => item.id === product.id,
  );
  if (!catalogProduct) return product;

  return {
    ...product,
    name: product.name || catalogProduct.name,
    description: product.description || catalogProduct.description,
    price: product.price || catalogProduct.price,
    compareAtPrice: product.compareAtPrice ?? catalogProduct.compareAtPrice,
    category: product.category || catalogProduct.category,
    subcategory: product.subcategory ?? catalogProduct.subcategory,
    images: product.images.length > 0 ? product.images : [catalogProduct.image],
    brand: product.brand || catalogProduct.brand,
    color: product.color ?? catalogProduct.color,
    rating: product.rating ?? catalogProduct.rating,
    reviewsCount: product.reviewsCount ?? catalogProduct.reviewsCount,
  };
}

const PRODUCT_CACHE_SECONDS = 86400; // 24 hours (On-Demand revalidation is triggered by admin & checkout actions)
const PRODUCT_VARIANT_SELECT = {
  id: true,
  productId: true,
  size: true,
  stock: true,
  price: true,
  compareAtPrice: true,
  wholesalePrice: true,
  additionalCost: true,
} as const;

const PRODUCT_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  sku: true,
  price: true,
  compareAtPrice: true,
  category: true,
  subcategory: true,
  brand: true,
  color: true,
  images: true,
  rating: true,
  reviewsCount: true,
  variants: { select: PRODUCT_VARIANT_SELECT },
} as const;

type SelectedProduct = Awaited<ReturnType<typeof fetchActiveProducts>>[number];

async function fetchActiveProducts() {
  return prisma.product.findMany({
    where: { status: "active" },
    select: PRODUCT_SELECT,
    orderBy: [{ shopSortOrder: "asc" }, { createdAt: "desc" }],
  });
}

function serializeProduct(product: SelectedProduct): ProductWithVariants {
  return enrichCatalogProduct({
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    sku: product.sku,
    price: Number(product.price),
    compareAtPrice: product.compareAtPrice == null ? null : Number(product.compareAtPrice),
    category: product.category,
    subcategory: product.subcategory,
    images: product.images,
    brand: product.brand || undefined,
    color: product.color,
    rating: Number(product.rating),
    reviewsCount: product.reviewsCount,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      productId: variant.productId,
      size: variant.size,
      stock: Number(variant.stock),
      price: variant.price == null ? null : Number(variant.price),
      compareAtPrice: variant.compareAtPrice == null ? null : Number(variant.compareAtPrice),
      wholesalePrice: variant.wholesalePrice == null ? null : Number(variant.wholesalePrice),
      additionalCost: variant.additionalCost == null ? null : Number(variant.additionalCost),
    })),
  });
}

const getCachedActiveProducts = unstable_cache(
  async () => sortProductsByAvailableSizes((await fetchActiveProducts()).map(serializeProduct)),
  ["deroma-active-products-v3"],
  { revalidate: PRODUCT_CACHE_SECONDS, tags: ["products"] },
);

const getCachedProductIndex = unstable_cache(
  async () => prisma.product.findMany({
    where: { status: "active" },
    select: { id: true, slug: true, name: true },
  }),
  ["deroma-active-product-index-v2"],
  { revalidate: PRODUCT_CACHE_SECONDS, tags: ["products"] },
);

function getCachedProductById(id: string) {
  return unstable_cache(
    async () => {
      const product = await prisma.product.findUnique({
        where: { id },
        select: PRODUCT_SELECT,
      });
      return product ? serializeProduct(product) : null;
    },
    ["deroma-product-by-id-v2", id],
    { revalidate: PRODUCT_CACHE_SECONDS, tags: ["products", `product:${id}`] },
  )();
}

export const FALLBACK_PRODUCTS: ProductWithVariants[] = CATALOG_PRODUCTS.map(
  toProductWithVariants,
);

// The bundled catalog is useful while developing without a database, but it
// must never appear on the live storefront when the production database has a
// transient connection problem.
const canUseFallbackCatalog = process.env.NODE_ENV !== "production";

export { getProductPath };

export const getActiveProducts = cache(async function getActiveProducts(): Promise<ProductWithVariants[]> {
  try {
    return await getCachedActiveProducts();
  } catch (error) {
    console.warn("Database connection issue while loading products:", error);
  }

  return canUseFallbackCatalog ? FALLBACK_PRODUCTS : [];
});

const HOME_SHELF_LIMIT = 12;

async function fetchHomeShelfProducts(
  configuredIds: string[],
  options?: { sortByAvailableSizes?: boolean },
) {
  const shouldSortBySizes = Boolean(options?.sortByAvailableSizes);

  if (configuredIds.length > 0) {
    const targetIds = shouldSortBySizes ? configuredIds : configuredIds.slice(0, HOME_SHELF_LIMIT);
    const configuredProducts = await prisma.product.findMany({
      where: { id: { in: targetIds }, status: "active" },
      select: PRODUCT_SELECT,
    });

    if (configuredProducts.length > 0) {
      const productsById = new Map(configuredProducts.map((product) => [product.id, product]));
      const ordered = targetIds
        .map((id) => productsById.get(id))
        .filter((product): product is (typeof configuredProducts)[number] => Boolean(product));

      if (shouldSortBySizes) {
        const serializedSorted = sortProductsByAvailableSizes(ordered.map(serializeProduct));
        return serializedSorted.slice(0, HOME_SHELF_LIMIT).map((item) => productsById.get(item.id)!);
      }

      return ordered;
    }
  }

  if (shouldSortBySizes) {
    const activeProducts = await prisma.product.findMany({
      where: { status: "active" },
      select: PRODUCT_SELECT,
      orderBy: [{ shopSortOrder: "asc" }, { createdAt: "desc" }],
    });
    const productsById = new Map(activeProducts.map((product) => [product.id, product]));
    const serializedSorted = sortProductsByAvailableSizes(activeProducts.map(serializeProduct));
    return serializedSorted.slice(0, HOME_SHELF_LIMIT).map((item) => productsById.get(item.id)!);
  }

  return prisma.product.findMany({
    where: { status: "active" },
    select: PRODUCT_SELECT,
    orderBy: { createdAt: "desc" },
    take: HOME_SHELF_LIMIT,
  });
}

/**
 * The homepage only renders two shelves of twelve products. Keep the full
 * catalog query for the shop/search/sitemap flows, but avoid sending every
 * active product and every variant to the homepage as the catalog grows.
 */
export async function getHomeProducts(input: {
  forYouProductIds?: string[];
  bestSellerProductIds?: string[];
}): Promise<{ products: ProductWithVariants[]; totalProductCount: number }> {
  try {
    const forYouIds = Array.from(new Set((input.forYouProductIds || []).filter(Boolean)));
    const bestSellerIds = Array.from(new Set((input.bestSellerProductIds || []).filter(Boolean)));

    const [forYou, bestSellers, totalProductCount] = await Promise.all([
      fetchHomeShelfProducts(forYouIds, { sortByAvailableSizes: true }),
      fetchHomeShelfProducts(bestSellerIds),
      prisma.product.count({ where: { status: "active" } }),
    ]);

    const productsById = new Map(
      [...forYou, ...bestSellers].map((product) => [product.id, serializeProduct(product)]),
    );

    return {
      products: Array.from(productsById.values()),
      totalProductCount,
    };
  } catch (error) {
    console.warn("Database connection issue while loading homepage products:", error);
    return {
      products: canUseFallbackCatalog ? FALLBACK_PRODUCTS.slice(0, HOME_SHELF_LIMIT) : [],
      totalProductCount: canUseFallbackCatalog ? FALLBACK_PRODUCTS.length : 0,
    };
  }
}

export const getProductsByIds = cache(async function getProductsByIds(ids: string[]): Promise<ProductWithVariants[]> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  if (!uniqueIds.length) return [];

  try {
    const getCachedRelatedProducts = unstable_cache(
      async () => (await prisma.product.findMany({
        where: { id: { in: uniqueIds }, status: "active" },
        select: PRODUCT_SELECT,
      })).map(serializeProduct),
      ["deroma-related-products-v2", ...uniqueIds.slice().sort()],
      { revalidate: PRODUCT_CACHE_SECONDS, tags: ["products"] },
    );
    const products = await getCachedRelatedProducts();
    return uniqueIds.flatMap((id) => {
      const product = products.find((candidate) => candidate.id === id);
      return product ? [product] : [];
    });
  } catch (error) {
    console.warn("Database connection issue while loading related products:", error);
    return [];
  }
});

export const getProductById = cache(async function getProductById(
  id: string,
): Promise<ProductWithVariants | null> {
  const fallbackProduct = FALLBACK_PRODUCTS.find((p) => p.id === id);

  try {
    const product = await getCachedProductById(id);

    if (product) {
      return product;
    }
  } catch (error) {
    console.warn("Database error during getProductById:", error);
  }

  try {
    const products = await getCachedProductIndex();
    const matchedProduct = products.find(
      (product) => slugifyProductName(product.name) === id,
    );
    if (matchedProduct) {
      return await getCachedProductById(matchedProduct.id);
    }
  } catch (error) {
    console.warn("Database error during slug product lookup:", error);
  }

  return canUseFallbackCatalog ? fallbackProduct || null : null;
});
