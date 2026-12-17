import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import AdminSuppliersWorkspace from "@/components/AdminSuppliersWorkspace";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  await requireAdmin();
  try {
    const [suppliers, invoices] = await Promise.all([
      prisma.supplier.findMany({
        include: {
          _count: { select: { products: true, invoices: true } },
          invoices: { select: { total: true, amountPaid: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.purchaseInvoice.findMany({
        include: { supplier: { select: { name: true } }, items: { select: { id: true } } },
        orderBy: { invoiceDate: "desc" },
      }),
    ]);

    return (
      <AdminSuppliersWorkspace
        suppliers={suppliers.map((supplier) => {
          const invoiceTotal = supplier.invoices.reduce((sum, invoice) => sum + Number(invoice.total), 0);
          const invoicePaid = supplier.invoices.reduce((sum, invoice) => sum + Number(invoice.amountPaid), 0);
          return {
            id: supplier.id,
            name: supplier.name,
            phone: supplier.phone,
            email: supplier.email,
            address: supplier.address,
            notes: supplier.notes,
            productCount: supplier._count.products,
            invoiceCount: supplier._count.invoices,
            invoiceTotal,
            invoicePaid,
            invoiceRemaining: Math.max(0, invoiceTotal - invoicePaid),
          };
        })}
        invoices={invoices.map((invoice) => ({
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          supplierId: invoice.supplierId,
          supplierName: invoice.supplier.name,
          invoiceDate: invoice.invoiceDate.toISOString(),
          status: invoice.status,
          total: Number(invoice.total),
          amountPaid: Number(invoice.amountPaid),
          itemCount: invoice.items.length,
        }))}
      />
    );
  } catch (error) {
    console.error("Unable to load suppliers page data:", error);
    return <AdminSuppliersWorkspace suppliers={[]} invoices={[]} />;
  }
}
