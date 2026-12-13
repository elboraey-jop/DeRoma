import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DELTA = 100;

async function main() {
  const result = await prisma.$transaction(async (tx) => {
    const productsPriceUpdated = await tx.product.updateMany({
      data: { price: { increment: DELTA } },
    });

    const productsCompareUpdated = await tx.product.updateMany({
      where: { compareAtPrice: { not: null } },
      data: { compareAtPrice: { increment: DELTA } },
    });

    const variantsPriceUpdated = await tx.productVariant.updateMany({
      where: { price: { not: null } },
      data: { price: { increment: DELTA } },
    });

    const variantsCompareUpdated = await tx.productVariant.updateMany({
      where: { compareAtPrice: { not: null } },
      data: { compareAtPrice: { increment: DELTA } },
    });

    return {
      productsPriceUpdated: productsPriceUpdated.count,
      productsCompareUpdated: productsCompareUpdated.count,
      variantsPriceUpdated: variantsPriceUpdated.count,
      variantsCompareUpdated: variantsCompareUpdated.count,
    };
  });

  console.log("Bulk price increase (+100 EGP) completed:", result);
}

main()
  .catch((err) => {
    console.error("Failed to update product prices:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
