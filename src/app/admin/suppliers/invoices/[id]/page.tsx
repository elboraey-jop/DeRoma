import { notFound } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import AdminPurchaseInvoiceDetailsView from "@/components/AdminPurchaseInvoiceDetailsView";

export const dynamic = "force-dynamic";

export default async function PurchaseInvoiceDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { edit } = await searchParams;
  const [invoice, suppliers, products, options] = await Promise.all([
    prisma.purchaseInvoice.findUnique({
      where: { id },
      include: { supplier: true, items: { include: { product: true, variant: true, lot: true } } },
    }),
    prisma.supplier.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.product.findMany({
      include: { variants: true },
      orderBy: { name: "asc" },
    }),
    prisma.catalogOption.findMany({
      where: { active: true },
      select: { category: true, type: true, name: true, value: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }).catch(() => []),
  ]);
  if (!invoice) notFound();

  const supplierPayments = await prisma.supplierPayment.findMany({
    where: { supplierId: invoice.supplierId },
    select: { id: true, amount: true, allocations: true },
  }).catch(() => []);

  let allocatedPaymentsCount = 0;
  let allocatedPaymentsTotal = 0;
  for (const payment of supplierPayments) {
    const rawAllocations = Array.isArray(payment.allocations)
      ? (payment.allocations as Array<{ invoiceId?: string; amount?: number }>)
      : [];
    const matching = rawAllocations.filter((a) => a?.invoiceId === invoice.id);
    if (matching.length > 0) {
      allocatedPaymentsCount += 1;
      allocatedPaymentsTotal += matching.reduce((sum, a) => sum + Number(a.amount || 0), 0);
    }
  }

  const variants = products.flatMap((product) => {
    const sizes = product.category === "shoes"
      ? ["36", "37", "38", "39", "40", "41", ...product.variants.map((variant) => variant.size)]
      : product.variants.map((variant) => variant.size);
    return Array.from(new Set(sizes)).map((size) => {
      const variant = product.variants.find((item) => item.size === size);
      return {
        id: variant?.id || `new:${product.id}:${size}`,
        productId: product.id,
        productName: product.name,
        category: product.category,
        image: product.images[0] || null,
        label: `${product.color || "No color"} · ${size} · ${product.sku || "No SKU"}`,
        size,
        stock: variant?.stock || 0,
        wholesalePrice: Number(variant?.wholesalePrice ?? product.wholesalePrice ?? 0),
        retailPrice: Number(variant?.price ?? product.price),
      };
    });
  });

  const catalogProducts = products.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.category,
    sku: product.sku,
    image: product.images[0] || null,
  }));

  type InvoiceItem = (typeof invoice.items)[number];
  const groupedProducts = new Map<string, { product: InvoiceItem["product"]; items: InvoiceItem[] }>();
  for (const item of invoice.items) {
    const group = groupedProducts.get(item.productId);
    if (group) group.items.push(item);
    else groupedProducts.set(item.productId, { product: item.product, items: [item] });
  }
  const productGroups = Array.from(groupedProducts.values());

  return (
    <AdminPurchaseInvoiceDetailsView
      suppliers={suppliers}
      variants={variants}
      productOptions={options}
      catalogProducts={catalogProducts}
      initialEdit={edit === "1"}
      invoice={{
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate.toISOString(),
        reference: invoice.reference,
        notes: invoice.notes,
        shippingCost: Number(invoice.shippingCost),
        discount: Number(invoice.discount),
        total: Number(invoice.total),
        amountPaid: Number(invoice.amountPaid),
        status: invoice.status,
        allocatedPaymentsCount,
        allocatedPaymentsTotal,
        supplier: {
          id: invoice.supplier.id,
          name: invoice.supplier.name,
        },
        productGroups: productGroups.map(({ product, items }) => ({
          product: {
            id: product.id,
            name: product.name,
            color: product.color,
            sku: product.sku,
            category: product.category,
            image: product.images[0] || null,
          },
          items: items.map((item) => ({
            id: item.id,
            variantId: item.variantId,
            productId: item.productId,
            size: item.variant.size,
            stock: item.variant.stock,
            quantity: item.quantity,
            remaining: item.lot?.remaining ?? item.quantity,
            wholesalePrice: Number(item.wholesalePrice),
            retailPrice: Number(item.retailPrice),
            lineTotal: Number(item.lineTotal),
            notes: item.notes,
          })),
        })),
      }}
    />
  );
}
