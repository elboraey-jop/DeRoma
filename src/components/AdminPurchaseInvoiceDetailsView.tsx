"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, Edit3, Save, X, Trash2 } from "lucide-react";
import AdminBackButton from "@/components/AdminBackButton";
import { useAdminI18n } from "@/providers/AdminI18nContext";
import { updatePurchaseInvoiceAction } from "@/app/admin/suppliers/actions";
import { toast } from "@/lib/toast";

export type PurchaseInvoiceDetailsProps = {
  initialEdit?: boolean;
  suppliers: Array<{ id: string; name: string }>;
  invoice: {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    reference: string | null;
    notes: string | null;
    shippingCost: number;
    discount: number;
    total: number;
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
        image: string | null;
      };
      items: Array<{
        id: string;
        size: string;
        quantity: number;
        remaining: number;
        wholesalePrice: number;
        retailPrice: number;
        lineTotal: number;
      }>;
    }>;
  };
};

type EditableItem = {
  id: string;
  size: string;
  quantity: number;
  soldQty: number;
  wholesalePrice: number;
  retailPrice: number;
};

export default function AdminPurchaseInvoiceDetailsView({
  initialEdit = false,
  suppliers,
  invoice,
}: PurchaseInvoiceDetailsProps) {
  const { lang, formatPrice, formatNumber } = useAdminI18n();
  const isRtl = lang === "ar";
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [isEditing, setIsEditing] = useState(initialEdit);
  const [supplierId, setSupplierId] = useState(invoice.supplier.id);
  const [invoiceDate, setInvoiceDate] = useState(invoice.invoiceDate.slice(0, 10));
  const [reference, setReference] = useState(invoice.reference || "");
  const [notes, setNotes] = useState(invoice.notes || "");
  const [shippingCost, setShippingCost] = useState(invoice.shippingCost);
  const [discount, setDiscount] = useState(invoice.discount);
  const [editableItems, setEditableItems] = useState<Record<string, EditableItem>>(() => {
    const map: Record<string, EditableItem> = {};
    for (const group of invoice.productGroups) {
      for (const item of group.items) {
        map[item.id] = {
          id: item.id,
          size: item.size,
          quantity: item.quantity,
          soldQty: Math.max(0, item.quantity - item.remaining),
          wholesalePrice: item.wholesalePrice,
          retailPrice: item.retailPrice,
        };
      }
    }
    return map;
  });

  const resetForm = () => {
    setSupplierId(invoice.supplier.id);
    setInvoiceDate(invoice.invoiceDate.slice(0, 10));
    setReference(invoice.reference || "");
    setNotes(invoice.notes || "");
    setShippingCost(invoice.shippingCost);
    setDiscount(invoice.discount);
    const map: Record<string, EditableItem> = {};
    for (const group of invoice.productGroups) {
      for (const item of group.items) {
        map[item.id] = {
          id: item.id,
          size: item.size,
          quantity: item.quantity,
          soldQty: Math.max(0, item.quantity - item.remaining),
          wholesalePrice: item.wholesalePrice,
          retailPrice: item.retailPrice,
        };
      }
    }
    setEditableItems(map);
  };

  const activeItemsList = Object.values(editableItems);
  const liveSubtotal = activeItemsList.reduce(
    (sum, item) => sum + Number(item.quantity || 0) * Number(item.wholesalePrice || 0),
    0,
  );
  const liveTotal = Math.max(0, liveSubtotal + Number(shippingCost || 0) - Number(discount || 0));

  const handleUpdateItem = (itemId: string, field: "quantity" | "wholesalePrice" | "retailPrice", value: number) => {
    setEditableItems((prev) => {
      const current = prev[itemId];
      if (!current) return prev;
      return {
        ...prev,
        [itemId]: {
          ...current,
          [field]: value,
        },
      };
    });
  };

  const handleRemoveItem = (itemId: string) => {
    if (activeItemsList.length <= 1) {
      toast.error(isRtl ? "يجب أن تحتوي الفاتورة على صنف واحد على الأقل." : "Invoice must keep at least one item.");
      return;
    }
    const target = editableItems[itemId];
    if (target && target.soldQty > 0) {
      toast.error(isRtl ? "لا يمكن حذف صنف تم بيع جزء منه." : "Cannot delete an item with sold units.");
      return;
    }
    setEditableItems((prev) => {
      const copy = { ...prev };
      delete copy[itemId];
      return copy;
    });
  };

  const handleSave = () => {
    startTransition(async () => {
      try {
        await updatePurchaseInvoiceAction({
          invoiceId: invoice.id,
          supplierId,
          invoiceDate,
          reference: reference.trim() || null,
          notes: notes.trim() || null,
          shippingCost: Number(shippingCost || 0),
          discount: Number(discount || 0),
          items: activeItemsList.map((item) => ({
            id: item.id,
            quantity: Number(item.quantity),
            wholesalePrice: Number(item.wholesalePrice),
            retailPrice: Number(item.retailPrice),
          })),
        });
        toast.success(isRtl ? "تم تحديث الفاتورة والمخزون بنجاح!" : "Invoice updated successfully!");
        setIsEditing(false);
        router.refresh();
      } catch (err: any) {
        toast.error(err?.message || (isRtl ? "تعذر حفظ التعديلات." : "Failed to update invoice."));
      }
    });
  };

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
              onClick={() => {
                resetForm();
                setIsEditing(true);
              }}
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
                  resetForm();
                  setIsEditing(false);
                }}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#942E3A]/20 bg-white px-3.5 py-2 text-xs font-bold text-[#6B1F2A] hover:bg-[#FFF9EB] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>{isRtl ? "إلغاء" : "Cancel"}</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50 transition cursor-pointer"
              >
                <Save className="h-4 w-4" />
                <span>{isPending ? (isRtl ? "جاري الحفظ..." : "Saving...") : (isRtl ? "حفظ التعديلات" : "Save Changes")}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {isEditing && (
        <section className="rounded-2xl border border-[#D8B46A]/50 bg-[#FFFDF5] p-4 shadow-xs sm:rounded-3xl sm:p-6">
          <h2 className="font-playfair text-sm font-bold text-[#942E3A] mb-3">
            {isRtl ? "بيانات الفاتورة" : "Invoice Details"}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div>
              <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "المورد" : "Supplier"}</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-xl border border-[#942E3A]/20 bg-white px-3 py-2 font-bold text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "تاريخ الفاتورة" : "Invoice Date"}</label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full rounded-xl border border-[#942E3A]/20 bg-white px-3 py-2 text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "الشحن" : "Shipping Cost"}</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={shippingCost}
                onChange={(e) => setShippingCost(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#942E3A]/20 bg-white px-3 py-2 text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "الخصم" : "Discount"}</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[#942E3A]/20 bg-white px-3 py-2 text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "مرجع / رقم ورقي" : "Reference"}</label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={isRtl ? "اختياري..." : "Optional..."}
                className="w-full rounded-xl border border-[#942E3A]/20 bg-white px-3 py-2 text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "ملاحظات" : "Notes"}</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isRtl ? "اختياري..." : "Optional..."}
                className="w-full rounded-xl border border-[#942E3A]/20 bg-white px-3 py-2 text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
              />
            </div>
          </div>
        </section>
      )}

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
                {isEditing && <th className="pb-3 text-center">{isRtl ? "حذف" : "Remove"}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#942E3A]/8">
              {invoice.productGroups.map(({ product, items }) => {
                const visibleItems = isEditing ? items.filter((i) => Boolean(editableItems[i.id])) : items;
                if (visibleItems.length === 0) return null;

                const totalQuantity = visibleItems.reduce(
                  (sum, item) => sum + (isEditing ? Number(editableItems[item.id]?.quantity || 0) : item.quantity),
                  0,
                );
                const totalRemaining = visibleItems.reduce((sum, item) => {
                  if (!isEditing) return sum + item.remaining;
                  const ed = editableItems[item.id];
                  return sum + Math.max(0, (ed?.quantity ?? item.quantity) - (ed?.soldQty ?? 0));
                }, 0);
                const totalLine = visibleItems.reduce((sum, item) => {
                  if (!isEditing) return sum + item.lineTotal;
                  const ed = editableItems[item.id];
                  return sum + Number(ed?.quantity || 0) * Number(ed?.wholesalePrice || 0);
                }, 0);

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
                        {visibleItems.map((item) => {
                          const ed = editableItems[item.id];
                          return (
                            <div key={item.id} className="flex items-center gap-2">
                              <span className="font-bold text-[#942E3A]">{item.size}</span>
                              {isEditing && ed ? (
                                <input
                                  type="number"
                                  min={Math.max(1, ed.soldQty)}
                                  value={ed.quantity}
                                  onChange={(e) =>
                                    handleUpdateItem(
                                      item.id,
                                      "quantity",
                                      Math.max(Math.max(1, ed.soldQty), parseInt(e.target.value, 10) || 1),
                                    )
                                  }
                                  className="w-16 rounded-lg border border-[#942E3A]/25 px-2 py-1 text-center font-bold text-[#942E3A]"
                                />
                              ) : (
                                <span className={isRtl ? "mr-2" : "ml-2"}>× {formatNumber(item.quantity)}</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-4 text-start">
                      <div className="space-y-1.5">
                        {visibleItems.map((item) => {
                          const ed = editableItems[item.id];
                          return (
                            <div key={item.id}>
                              {isEditing && ed ? (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={ed.wholesalePrice}
                                  onChange={(e) =>
                                    handleUpdateItem(item.id, "wholesalePrice", Math.max(0, Number(e.target.value) || 0))
                                  }
                                  className="w-24 rounded-lg border border-[#942E3A]/25 px-2 py-1 font-bold text-[#942E3A]"
                                />
                              ) : (
                                formatPrice(item.wholesalePrice)
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-4 text-start">
                      <div className="space-y-1.5">
                        {visibleItems.map((item) => {
                          const ed = editableItems[item.id];
                          return (
                            <div key={item.id}>
                              {isEditing && ed ? (
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  value={ed.retailPrice}
                                  onChange={(e) =>
                                    handleUpdateItem(item.id, "retailPrice", Math.max(0, Number(e.target.value) || 0))
                                  }
                                  className="w-24 rounded-lg border border-[#942E3A]/25 px-2 py-1 font-bold text-[#942E3A]"
                                />
                              ) : (
                                formatPrice(item.retailPrice)
                              )}
                            </div>
                          );
                        })}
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
                    {isEditing && (
                      <td className="py-4 text-center">
                        <div className="space-y-1.5 flex flex-col items-center">
                          {visibleItems.map((item) => {
                            const ed = editableItems[item.id];
                            const disabled = !ed || ed.soldQty > 0 || activeItemsList.length <= 1;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                disabled={disabled}
                                onClick={() => handleRemoveItem(item.id)}
                                title={
                                  ed && ed.soldQty > 0
                                    ? (isRtl ? "لا يمكن حذف صنف تم بيع جزء منه" : "Has sold units")
                                    : (isRtl ? "حذف البند" : "Remove item")
                                }
                                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-3 space-y-2.5 sm:hidden">
          {invoice.productGroups.map(({ product, items }) => {
            const visibleItems = isEditing ? items.filter((i) => Boolean(editableItems[i.id])) : items;
            if (visibleItems.length === 0) return null;

            const totalQuantity = visibleItems.reduce(
              (sum, item) => sum + (isEditing ? Number(editableItems[item.id]?.quantity || 0) : item.quantity),
              0,
            );
            const totalRemaining = visibleItems.reduce((sum, item) => {
              if (!isEditing) return sum + item.remaining;
              const ed = editableItems[item.id];
              return sum + Math.max(0, (ed?.quantity ?? item.quantity) - (ed?.soldQty ?? 0));
            }, 0);
            const totalLine = visibleItems.reduce((sum, item) => {
              if (!isEditing) return sum + item.lineTotal;
              const ed = editableItems[item.id];
              return sum + Number(ed?.quantity || 0) * Number(ed?.wholesalePrice || 0);
            }, 0);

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
                  {visibleItems.map((item) => {
                    const ed = editableItems[item.id];
                    return isEditing && ed ? (
                      <div key={item.id} className="grid grid-cols-3 gap-1.5 items-center">
                        <div>
                          <span className="block text-[9px] text-[#6B1F2A]/60">{isRtl ? `مقاس ${item.size}` : `Size ${item.size}`}</span>
                          <input
                            type="number"
                            min={Math.max(1, ed.soldQty)}
                            value={ed.quantity}
                            onChange={(e) =>
                              handleUpdateItem(item.id, "quantity", Math.max(Math.max(1, ed.soldQty), parseInt(e.target.value, 10) || 1))
                            }
                            className="w-full rounded-lg border border-[#942E3A]/20 bg-white px-2 py-1 text-center font-bold text-[#942E3A]"
                          />
                        </div>
                        <div>
                          <span className="block text-[9px] text-[#6B1F2A]/60">{isRtl ? "الجملة" : "Wholesale"}</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={ed.wholesalePrice}
                            onChange={(e) => handleUpdateItem(item.id, "wholesalePrice", Math.max(0, Number(e.target.value) || 0))}
                            className="w-full rounded-lg border border-[#942E3A]/20 bg-white px-2 py-1 font-bold text-[#942E3A]"
                          />
                        </div>
                        <div>
                          <span className="block text-[9px] text-[#6B1F2A]/60">{isRtl ? "البيع" : "Selling"}</span>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={ed.retailPrice}
                            onChange={(e) => handleUpdateItem(item.id, "retailPrice", Math.max(0, Number(e.target.value) || 0))}
                            className="w-full rounded-lg border border-[#942E3A]/20 bg-white px-2 py-1 font-bold text-[#942E3A]"
                          />
                        </div>
                      </div>
                    ) : (
                      <div key={item.id} className="grid grid-cols-[1fr_auto] gap-2">
                        <span className="font-bold text-[#942E3A]">
                          {isRtl ? `مقاس ${item.size} · كمية ${formatNumber(item.quantity)}` : `Size ${item.size} · Qty ${item.quantity}`}
                        </span>
                        <span>
                          {formatPrice(item.wholesalePrice)} / {formatPrice(item.retailPrice)}
                        </span>
                      </div>
                    );
                  })}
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

        <div className="mt-4 flex items-center justify-between rounded-xl bg-[#FFF9EB] p-3 text-xs text-[#6B1F2A]/75 sm:mt-5 sm:rounded-2xl sm:p-4">
          <span>{isRtl ? "إجمالي الفاتورة المدفوع" : "Total Invoice Paid"}</span>
          <strong className="font-playfair text-base font-bold text-[#942E3A] sm:text-lg">
            {formatPrice(isEditing ? liveTotal : invoice.total)}
          </strong>
        </div>
      </section>
    </div>
  );
}
