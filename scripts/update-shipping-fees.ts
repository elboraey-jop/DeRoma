import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const includeExceptions = process.argv.includes("--include-exceptions");

  const result = await prisma.$transaction(async (tx) => {
    // Update [100, 150) -> 150 first so zones raised to 100 are not raised again to 150
    const zonesTo150 = await tx.shippingZone.updateMany({
      where: { fee: { gte: 100, lt: 150 } },
      data: { fee: 150 },
    });

    const zonesTo100 = await tx.shippingZone.updateMany({
      where: { fee: { lt: 100 } },
      data: { fee: 100 },
    });

    let exceptionsTo150 = 0;
    let exceptionsTo100 = 0;

    if (includeExceptions) {
      const ex150 = await tx.shippingZoneException.updateMany({
        where: { fee: { gte: 100, lt: 150 } },
        data: { fee: 150 },
      });
      const ex100 = await tx.shippingZoneException.updateMany({
        where: { fee: { lt: 100 } },
        data: { fee: 100 },
      });
      exceptionsTo150 = ex150.count;
      exceptionsTo100 = ex100.count;
    }

    return {
      zonesTo150: zonesTo150.count,
      zonesTo100: zonesTo100.count,
      exceptionsTo150,
      exceptionsTo100,
    };
  });

  const updatedZones = await prisma.shippingZone.findMany({
    include: { exceptions: true },
    orderBy: { fee: "asc" },
  });

  console.log("Shipping fees updated successfully:", result);
  console.log("\nCurrent shipping zones:");
  for (const zone of updatedZones) {
    console.log(`- ${zone.name}: ${zone.fee} EGP (${zone.governorates.length} governorates)`);
    for (const ex of zone.exceptions) {
      console.log(`  * Exception [${ex.city}]: ${ex.fee} EGP`);
    }
  }
}

main()
  .catch((err) => {
    console.error("Failed to update shipping fees:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
