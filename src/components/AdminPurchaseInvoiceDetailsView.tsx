"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, Edit3, X, Trash2, AlertTriangle, Loader2, CheckCircle2 } from "lucide-react";
import AdminBackButton from "@/components/AdminBackButton";
import AdminPurchaseInvoiceForm, {
  type ExistingInvoiceInitialData,
  type VariantOption,
} from "@/components/AdminPurchaseInvoiceForm";
import type { CatalogOption, RelatedProduct, Supplier } from "@/components/AdminProductCreateForm";
import { deletePurchaseInvoiceAction } from "@/app/admin/suppliers/actions";
import { useAdminI18n } from "@/providers/AdminI18nContext";

export type PurchaseInvoiceDetailsProps = {
  initialEdit?: boolean;
  suppliers: Supplier[];
  variants: VariantOption[];
  productOptions: CatalogOption[];
  catalogProducts: RelatedProduct[];
  invoice: {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    reference: string | null;
    notes: string | null;
    shippingCost: number;
    discount: number;
    total: number;
    amountPaid: number;
    status: string;
    allocatedPaymentsCount?: number;
    allocatedPaymentsTotal?: number;
    supplier: {
      id: string;
      name: string;
    };
    productGroups: Array<{
      product: {
        id: string;
        name: string;
        color: string | null;
        sku: string | null;
        category: string;
        image: string | null;
      };
      items: Array<{
        id: string;
        variantId: string;
        productId: string;
        size: string;
        stock: number;
        quantity: number;
        remaining: number;
        wholesalePrice: number;
        retailPrice: number;
        lineTotal: number;
        notes: string | null;
      }>;
    }>;
  };
};

export default function AdminPurchaseInvoiceDetailsView({
  initialEdit = false,
  suppliers,
  variants,
  productOptions,
  catalogProducts,
  invoice,
}: PurchaseInvoiceDetailsProps) {
  const { lang, formatPrice, formatNumber } = useAdminI18n();
  const isRtl = lang === "ar";
  const router = useRouter();

  const [isEditing, setIsEditing] = useState(initialEdit);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const deleteSummary = useMemo(() => {
    const allItems = invoice.productGroups.flatMap(({ product, items }) =>
      items.map((item) => ({ ...item, productName: product.name })),
    );
    const totalUnits = allItems.reduce((sum, item) => sum + item.quantity, 0);
    const blockers: string[] = [];
    for (const item of allItems) {
      const soldQty = Math.max(0, item.quantity - item.remaining);
      if (soldQty > 0) {
        blockers.push(
          isRtl
            ? `${item.productName} (مقاس ${item.size}): تم بيع ${formatNumber(soldQty)} قطعة من أصل ${formatNumber(item.quantity)}`
            : `${item.productName} (size ${item.size}): ${soldQty} of ${item.quantity} already sold`,
        );
      } else if (item.stock < item.quantity) {
        blockers.push(
          isRtl
            ? `${item.productName} (مقاس ${item.size}): المخزون الحالي (${formatNumber(item.stock)}) أقل من كمية الفاتورة (${formatNumber(item.quantity)})`
            : `${item.productName} (size ${item.size}): current stock (${item.stock}) is below invoice qty (${item.quantity})`,
        );
      }
    }
    const remainingDebt = Math.max(0, invoice.total - invoice.amountPaid);
    return {
      linesCount: allItems.length,
      productsCount: invoice.productGroups.length,
      totalUnits,
      remainingDebt,
      allocatedPaymentsCount: invoice.allocatedPaymentsCount ?? 0,
      allocatedPaymentsTotal: invoice.allocatedPaymentsTotal ?? 0,
      blockers,
      canDelete: blockers.length === 0,
    };
  }, [invoice, isRtl, formatNumber]);

  const handleConfirmDelete = async () => {
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const result = await deletePurchaseInvoiceAction(invoice.id);
      if (result?.success) {
        setShowDeleteModal(false);
        router.push(`/admin/suppliers/${result.supplierId}`);
        router.refresh();
      }
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : isRtl
            ? "تعذر حذف الفاتورة، حاول مرة أخرى."
            : "Failed to delete invoice. Please try again.",
      );
      setIsDeleting(false);
    }
  };

  const initialInvoiceData = useMemo<ExistingInvoiceInitialData>(() => ({
    id: invoice.id,
    supplierId: invoice.supplier.id,
    invoiceDate: invoice.invoiceDate,
    reference: invoice.reference,
    notes: invoice.notes,
    shippingCost: invoice.shippingCost,
    discount: invoice.discount,
    amountPaid: invoice.amountPaid,
    status: invoice.status,
    items: invoice.productGroups.flatMap(({ product, items }) =>
      items.map((item) => ({
        invoiceItemId: item.id,
        variantId: item.variantId,
        productId: item.productId,
        productName: product.name,
        category: product.category,
        image: product.image,
        label: `${product.color || "No color"} · ${item.size} · ${product.sku || "No SKU"}`,
        size: item.size,
        stock: item.stock,
        quantity: item.quantity,
        soldQty: Math.max(0, item.quantity - item.remaining),
        wholesalePrice: item.wholesalePrice,
        retailPrice: item.retailPrice,
        notes: item.notes,
      })),
    ),
  }), [invoice]);

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="mx-auto max-w-6xl space-y-4 text-start sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AdminBackButton fallbackHref="/admin/suppliers" />
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-[#D8B46A] sm:text-[10px]">
              {isRtl ? "فاتورة شراء" : "Purchase invoice"}
            </p>
            <h1 className="mt-0.5 font-playfair text-2xl font-black sm:mt-1 sm:text-3xl">
              {invoice.invoiceNumber}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isEditing ? (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#942E3A] px-4 py-2 text-xs font-bold text-[#FFF9EB] shadow-sm transition hover:bg-[#7A242F] cursor-pointer"
            >
              <Edit3 className="h-4 w-4 text-[#D8B46A]" />
              <span>{isRtl ? "تعديل الفاتورة" : "Edit Invoice"}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setShowDeleteModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 hover:border-rose-300 transition cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>{isRtl ? "حذف الفاتورة" : "Delete Invoice"}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#942E3A]/20 bg-white px-3.5 py-2 text-xs font-bold text-[#6B1F2A] hover:bg-[#FFF9EB] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>{isRtl ? "إلغاء التعديل" : "Cancel"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {isEditing ? (
        <AdminPurchaseInvoiceForm
          key={`${invoice.id}-${invoice.total}-${invoice.productGroups.length}`}
          mode="edit"
          suppliers={suppliers}
          variants={variants}
          productOptions={productOptions}
          catalogProducts={catalogProducts}
          initialInvoice={initialInvoiceData}
          onCancelEdit={() => setIsEditing(false)}
          onEditSuccess={() => {
            setIsEditing(false);
            router.refresh();
          }}
        />
      ) : (
        <section className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 shadow-xs sm:rounded-3xl sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-[#D8B46A]" />
              <h2 className="font-playfair text-base font-bold sm:text-xl">
                {isRtl ? "الأصناف المستلمة" : "Received products"}
              </h2>
            </div>
            <Link
              href={`/admin/suppliers/${invoice.supplier.id}`}
              className="rounded-xl border border-[#942E3A]/15 bg-[#FFF9EB] px-3 py-1.5 text-[10px] font-bold text-[#942E3A] transition hover:bg-[#F2DFC0]"
            >
              <span data-admin-i18n-skip>{invoice.supplier.name}</span>
            </Link>
          </div>

          <div className="mt-4 hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[900px] text-start text-xs">
              <thead className="border-b border-[#942E3A]/10 text-[10px] uppercase tracking-wide text-[#6B1F2A]/55">
                <tr>
                  <th className="pb-3 text-start">{isRtl ? "المنتج" : "Product"}</th>
                  <th className="pb-3 text-start">{isRtl ? "المقاسات / الكميات" : "Sizes / quantities"}</th>
                  <th className="pb-3 text-start">{isRtl ? "سعر الجملة" : "Wholesale"}</th>
                  <th className="pb-3 text-start">{isRtl ? "سعر البيع" : "Selling"}</th>
                  <th className="pb-3 text-start">{isRtl ? "المتبقي" : "Remaining"}</th>
                  <th className="pb-3 text-end">{isRtl ? "إجمالي المنتج" : "Product total"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#942E3A]/8">
                {invoice.productGroups.map(({ product, items }) => {
                  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
                  const totalRemaining = items.reduce((sum, item) => sum + item.remaining, 0);
                  const totalLine = items.reduce((sum, item) => sum + item.lineTotal, 0);

                  return (
                    <tr key={product.id}>
                      <td className="py-4 text-start font-bold text-[#942E3A]">
                        <Link href={`/admin/products/${product.id}`} className="flex items-center gap-3 hover:underline">
                          {product.image ? (
                            <img src={product.image} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                          ) : (
                            <span className="h-11 w-11 shrink-0 rounded-xl bg-[#F2DFC0]" />
                          )}
                          <span>
                            <span data-admin-i18n-skip className="block">{product.name}</span>
                            <span className="mt-1 block text-[10px] font-normal text-[#6B1F2A]/60">
                              {product.color || (isRtl ? "بدون لون" : "No color")} · {product.sku || (isRtl ? "بدون كود" : "No SKU")}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="py-4 text-start text-[#6B1F2A]/70">
                        <div className="space-y-1.5">
                          {items.map((item) => (
                            <div key={item.id} className="flex items-center gap-2">
                              <span className="font-bold text-[#942E3A]">{item.size}</span>
                              <span className={isRtl ? "mr-2" : "ml-2"}>× {formatNumber(item.quantity)}</span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-4 text-start">
                        <div className="space-y-1.5">
                          {items.map((item) => (
                            <div key={item.id}>{formatPrice(item.wholesalePrice)}</div>
                          ))}
                        </div>
                      </td>
                      <td className="py-4 text-start">
                        <div className="space-y-1.5">
                          {items.map((item) => (
                            <div key={item.id}>{formatPrice(item.retailPrice)}</div>
                          ))}
                        </div>
                      </td>
                      <td className="py-4 text-start font-bold text-[#D8B46A]">
                        {formatNumber(totalRemaining)}
                      </td>
                      <td className="py-4 text-end font-bold text-[#942E3A]">
                        {formatPrice(totalLine)}
                        <span className="mt-1 block text-[10px] font-normal text-[#6B1F2A]/55">
                          {formatNumber(totalQuantity)} {isRtl ? "قطعة" : "units"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-3 space-y-2.5 sm:hidden">
            {invoice.productGroups.map(({ product, items }) => {
              const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
              const totalRemaining = items.reduce((sum, item) => sum + item.remaining, 0);
              const totalLine = items.reduce((sum, item) => sum + item.lineTotal, 0);

              return (
                <div key={product.id} className="space-y-2 rounded-xl border border-[#942E3A]/10 bg-[#FFF9EB]/40 p-3 text-xs">
                  <div className="flex items-start justify-between gap-2 border-b border-[#942E3A]/10 pb-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {product.image ? (
                        <img src={product.image} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <span className="h-10 w-10 shrink-0 rounded-lg bg-[#F2DFC0]" />
                      )}
                      <div className="min-w-0">
                        <Link href={`/admin/products/${product.id}`} className="block truncate font-bold text-[#942E3A] hover:underline">
                          <span data-admin-i18n-skip>{product.name}</span>
                        </Link>
                        <p className="mt-0.5 text-[10px] text-[#6B1F2A]/60">
                          {product.color || (isRtl ? "بدون لون" : "No color")} · {product.sku || (isRtl ? "بدون كود" : "No SKU")}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold text-[#942E3A]">
                      {formatPrice(totalLine)}
                    </span>
                  </div>
                  <div className="space-y-2 border-b border-[#942E3A]/10 pb-2 text-[11px]">
                    {items.map((item) => (
                      <div key={item.id} className="grid grid-cols-[1fr_auto] gap-2">
                        <span className="font-bold text-[#942E3A]">
                          {isRtl ? `مقاس ${item.size} · كمية ${formatNumber(item.quantity)}` : `Size ${item.size} · Qty ${item.quantity}`}
                        </span>
                        <span>
                          {formatPrice(item.wholesalePrice)} / {formatPrice(item.retailPrice)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#6B1F2A]/60">
                    <span>
                      {formatNumber(totalQuantity)} {isRtl ? "قطعة" : "units"} · {formatNumber(totalRemaining)} {isRtl ? "متبقي" : "remaining"}
                    </span>
                    <span className="font-bold text-[#942E3A]">
                      {isRtl ? "إجمالي المنتج" : "Product total"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {(() => {
            const remaining = Math.max(0, invoice.total - invoice.amountPaid);
            const isPaid = remaining <= 0.005;
            const isUnpaid = invoice.amountPaid <= 0.005 && !isPaid;
            return (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FFF9EB] p-3 text-xs text-[#6B1F2A]/75 sm:mt-5 sm:rounded-2xl sm:p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                      isPaid
                        ? "bg-emerald-100 text-emerald-800"
                        : isUnpaid
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {isPaid
                      ? (isRtl ? "مسددة بالكامل" : "Fully paid")
                      : isUnpaid
                        ? (isRtl ? "آجل" : "Deferred")
                        : (isRtl ? "مدفوعة جزئياً" : "Partially paid")}
                  </span>
                  <span>{isRtl ? "إجمالي الفاتورة" : "Invoice Total"}</span>
                  {remaining > 0.005 && (
                    <span className="text-[11px] font-semibold text-[#6B1F2A]">
                      ({isRtl ? `المدفوع: ${formatPrice(invoice.amountPaid)} · المتبقي: ` : `Paid: ${formatPrice(invoice.amountPaid)} · Remaining: `}
                      <strong className="text-rose-700">{formatPrice(remaining)}</strong>)
                    </span>
                  )}
                </div>
                <strong className="font-playfair text-base font-bold text-[#942E3A] sm:text-lg">
                  {formatPrice(invoice.total)}
                </strong>
              </div>
            );
          })()}
        </section>
      )}

      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => {
            if (!isDeleting) setShowDeleteModal(false);
          }}
        >
          <div
            dir={isRtl ? "rtl" : "ltr"}
            className="w-full max-w-lg rounded-2xl border border-[#942E3A]/15 bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
                  <Trash2 className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-playfair text-lg font-black text-[#6B1F2A]">
                    {isRtl ? "حذف الفاتورة بذكاء" : "Smart Invoice Deletion"}
                  </h3>
                  <p className="text-xs font-semibold text-[#6B1F2A]/65">
                    {invoice.invoiceNumber} · <span data-admin-i18n-skip>{invoice.supplier.name}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDeleteModal(false)}
                className="rounded-lg p-1.5 text-[#6B1F2A]/60 transition hover:bg-[#FFF9EB] hover:text-[#6B1F2A] disabled:opacity-50 cursor-pointer"
                aria-label={isRtl ? "إغلاق" : "Close"}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 rounded-2xl border border-[#942E3A]/10 bg-[#FFF9EB]/60 p-4 text-xs text-[#6B1F2A]">
              <p className="font-bold text-[#942E3A]">
                {isRtl ? "ماذا سيحدث عند حذف الفاتورة:" : "What will happen when deleted:"}
              </p>
              <ul className="space-y-2">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    {isRtl ? (
                      <>
                        سيتم خصم <strong>{formatNumber(deleteSummary.totalUnits)} قطعة</strong> من مخزون{" "}
                        <strong>{formatNumber(deleteSummary.linesCount)} مقاس</strong> وحذف دفعات المخزون الخاصة بهذه الفاتورة فقط،{" "}
                        <strong className="text-emerald-700">بدون حذف المنتجات أو المقاسات نفسها</strong>.
                      </>
                    ) : (
                      <>
                        <strong>{deleteSummary.totalUnits} units</strong> across{" "}
                        <strong>{deleteSummary.linesCount} size lines</strong> will be subtracted from stock and their inventory lots removed —{" "}
                        <strong className="text-emerald-700">products and variants are kept</strong>.
                      </>
                    )}
                  </span>
                </li>

                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    {isRtl ? (
                      <>
                        سيتم عكس المبلغ المدفوع <strong>{formatPrice(invoice.amountPaid)}</strong> وإرجاعه للخزينة/السيولة في الشؤون المالية
                        {deleteSummary.remainingDebt > 0.005 ? (
                          <>
                            {" "}وإلغاء المديونية المتبقية للمورد <strong>{formatPrice(deleteSummary.remainingDebt)}</strong>
                          </>
                        ) : null}
                        .
                      </>
                    ) : (
                      <>
                        Paid amount <strong>{formatPrice(invoice.amountPaid)}</strong> will be reversed in Financials
                        {deleteSummary.remainingDebt > 0.005 ? (
                          <>
                            {" "}and remaining supplier debt <strong>{formatPrice(deleteSummary.remainingDebt)}</strong> will be cleared
                          </>
                        ) : null}
                        .
                      </>
                    )}
                  </span>
                </li>

                {deleteSummary.allocatedPaymentsCount > 0 && (
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      {isRtl ? (
                        <>
                          سيتم تعديل/إلغاء <strong>{formatNumber(deleteSummary.allocatedPaymentsCount)} دفعة مورد</strong> مخصصة لهذه الفاتورة بإجمالي{" "}
                          <strong>{formatPrice(deleteSummary.allocatedPaymentsTotal)}</strong> تلقائياً.
                        </>
                      ) : (
                        <>
                          <strong>{deleteSummary.allocatedPaymentsCount} supplier payment(s)</strong> allocated to this invoice totaling{" "}
                          <strong>{formatPrice(deleteSummary.allocatedPaymentsTotal)}</strong> will be reversed automatically.
                        </>
                      )}
                    </span>
                  </li>
                )}
              </ul>
            </div>

            {!deleteSummary.canDelete && (
              <div className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {isRtl
                      ? "لا يمكن حذف هذه الفاتورة حالياً:"
                      : "This invoice cannot be deleted right now:"}
                  </span>
                </div>
                <ul className="mt-2 list-inside list-disc space-y-1 text-[11px]">
                  {deleteSummary.blockers.map((msg, idx) => (
                    <li key={idx}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            {deleteError && (
              <div className="mt-3 whitespace-pre-line rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setShowDeleteModal(false)}
                className="rounded-xl border border-[#942E3A]/20 bg-white px-4 py-2 text-xs font-bold text-[#6B1F2A] transition hover:bg-[#FFF9EB] disabled:opacity-50 cursor-pointer"
              >
                {isRtl ? "تراجع" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={!deleteSummary.canDelete || isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{isRtl ? "جاري الحذف وعكس الكميات والفلوس..." : "Deleting & reversing..."}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>{isRtl ? "تأكيد حذف الفاتورة" : "Confirm Delete"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
