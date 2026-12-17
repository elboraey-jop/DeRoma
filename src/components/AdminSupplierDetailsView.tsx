"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  FileText,
  Mail,
  MapPin,
  Phone,
  Package,
  Plus,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import AdminBackButton from "@/components/AdminBackButton";
import {
  deleteSupplierPaymentAction,
  recordSupplierPaymentAction,
} from "@/app/admin/suppliers/actions";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "@/providers/AdminI18nContext";

export type SupplierDetailsProps = {
  supplier: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    notes: string | null;
    products: Array<{
      id: string;
      name: string;
      stock: number;
    }>;
    invoices: Array<{
      id: string;
      invoiceNumber: string;
      invoiceDate: string;
      itemCount: number;
      total: number;
      amountPaid: number;
      status: string;
    }>;
    payments: Array<{
      id: string;
      amount: number;
      paymentAccount: string;
      date: string;
      notes: string | null;
      allocations: Array<{
        invoiceId: string;
        invoiceNumber: string;
        amount: number;
      }>;
    }>;
  };
  totalPurchases: number;
  totalPaid: number;
  totalRemaining: number;
  totalUnits: number;
};

const ACCOUNT_LABELS_AR: Record<string, string> = {
  cash: "الرصيد النقدي",
  instapay_visa: "إنستا باي / فيزا",
  wallet: "المحافظ الإلكترونية",
};

const ACCOUNT_LABELS_EN: Record<string, string> = {
  cash: "Cash on Hand",
  instapay_visa: "InstaPay / Visa",
  wallet: "E-Wallets",
};

export default function AdminSupplierDetailsView({
  supplier,
  totalPurchases,
  totalPaid,
  totalRemaining,
  totalUnits,
}: SupplierDetailsProps) {
  const { lang, formatPrice, formatNumber, formatDate } = useAdminI18n();
  const isRtl = lang === "ar";
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payAccount, setPayAccount] = useState<"cash" | "instapay_visa" | "wallet">("cash");
  const [payNotes, setPayNotes] = useState("");
  const [payError, setPayError] = useState("");

  const openInvoicesOldestFirst = useMemo(() => {
    return [...supplier.invoices]
      .filter((inv) => inv.total - inv.amountPaid > 0.005)
      .sort((a, b) => new Date(a.invoiceDate).getTime() - new Date(b.invoiceDate).getTime());
  }, [supplier.invoices]);

  const fifoPreview = useMemo(() => {
    let remainingToAllocate = Math.min(Number(payAmount) || 0, totalRemaining);
    if (remainingToAllocate <= 0) return [];
    const list: Array<{ invoiceId: string; invoiceNumber: string; applied: number; remainingAfter: number }> = [];
    for (const inv of openInvoicesOldestFirst) {
      if (remainingToAllocate <= 0.005) break;
      const invRem = Math.max(0, inv.total - inv.amountPaid);
      const applied = Math.min(remainingToAllocate, invRem);
      list.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        applied,
        remainingAfter: Math.max(0, invRem - applied),
      });
      remainingToAllocate = Math.max(0, remainingToAllocate - applied);
    }
    return list;
  }, [payAmount, totalRemaining, openInvoicesOldestFirst]);

  const openPaymentModal = () => {
    setPayAmount("");
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayAccount("cash");
    setPayNotes("");
    setPayError("");
    setPaymentModalOpen(true);
  };

  const handleRecordPayment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPayError("");
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayError(isRtl ? "يرجى إدخال مبلغ صحيح أكبر من صفر." : "Enter a valid positive amount.");
      return;
    }
    if (amt > totalRemaining + 0.01) {
      setPayError(
        isRtl
          ? `المبلغ أكبر من إجمالي المتبقي للتاجر (${formatPrice(totalRemaining)}).`
          : `Amount exceeds remaining balance (${formatPrice(totalRemaining)}).`,
      );
      return;
    }

    const formData = new FormData();
    formData.set("supplierId", supplier.id);
    formData.set("amount", String(amt));
    formData.set("paymentAccount", payAccount);
    formData.set("date", payDate);
    formData.set("notes", payNotes.trim());

    startTransition(async () => {
      try {
        await recordSupplierPaymentAction(formData);
        toast.success(isRtl ? "تم تسجيل الدفعة وتوزيعها على أقدم الفواتير بنجاح!" : "Payment recorded and applied FIFO!");
        setPaymentModalOpen(false);
        router.refresh();
      } catch (err: any) {
        setPayError(err?.message || (isRtl ? "تعذر تسجيل الدفعة." : "Failed to record payment."));
      }
    });
  };

  const handleDeletePayment = (paymentId: string) => {
    if (!confirm(isRtl ? "هل أنت متأكد من حذف هذه الدفعة وإرجاع قيمتها لمديونية الفواتير؟" : "Delete this payment and restore the debt?")) {
      return;
    }
    startTransition(async () => {
      try {
        await deleteSupplierPaymentAction(paymentId);
        toast.success(isRtl ? "تم حذف الدفعة وتحديث أرصدة الفواتير." : "Payment deleted.");
        router.refresh();
      } catch (err: any) {
        toast.error(err?.message || (isRtl ? "تعذر حذف الدفعة." : "Failed to delete payment."));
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
              {isRtl ? "ملف التوريد" : "Procurement profile"}
            </p>
            <h1 className="mt-0.5 font-playfair text-2xl font-black sm:mt-1 sm:text-3xl">
              {supplier.name}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={openPaymentModal}
          disabled={totalRemaining <= 0.005 || isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
        >
          <Wallet className="h-4 w-4" />
          <span>{isRtl ? "تسجيل دفعة سداد" : "Record payment"}</span>
        </button>
      </div>

      <section className="grid gap-3 sm:gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl bg-[#942E3A] p-4 text-[#FFF9EB] sm:rounded-3xl sm:p-8">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D8B46A] text-[#942E3A] sm:h-14 sm:w-14 sm:rounded-2xl">
              <Building2 className="h-5 w-5 sm:h-7 sm:w-7" />
            </div>
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#D8B46A] sm:text-[10px]">
                {isRtl ? "حساب المورد" : "Supplier account"}
              </p>
              <h2 className="mt-0.5 font-playfair text-xl font-black sm:text-3xl">
                {supplier.name}
              </h2>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5 text-xs sm:mt-7 sm:grid-cols-2 sm:gap-3">
            <div className="space-y-2 rounded-xl bg-white/10 p-3 sm:space-y-3 sm:rounded-2xl sm:p-4">
              <p className="flex items-center gap-2 text-[11px] sm:text-xs">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#D8B46A]" />
                <span dir="ltr" className={isRtl ? "text-right" : "text-left"}>
                  {supplier.phone || (isRtl ? "لم يحدد رقم هاتف" : "No phone")}
                </span>
              </p>
              <p className="flex items-center gap-2 text-[11px] sm:text-xs break-all">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#D8B46A]" />
                <span dir="ltr" className={isRtl ? "text-right" : "text-left"}>
                  {supplier.email || (isRtl ? "لم يحدد بريد إلكتروني" : "No email")}
                </span>
              </p>
              <p className="flex items-center gap-2 text-[11px] sm:text-xs">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D8B46A]" />
                <span>{supplier.address || (isRtl ? "لم يحدد عنوان" : "No address")}</span>
              </p>
            </div>

            <div className="rounded-xl bg-white/10 p-3 sm:rounded-2xl sm:p-4">
              <p className="text-[11px] font-bold text-[#D8B46A] sm:text-xs">
                {isRtl ? "ملاحظات" : "Notes"}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-white/80 sm:mt-2 sm:text-xs">
                {supplier.notes || (isRtl ? "لا توجد ملاحظات توريد مسجلة حتى الآن." : "No purchasing notes added yet.")}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          <div className="rounded-2xl border border-[#942E3A]/10 bg-white p-3.5 sm:rounded-3xl sm:p-5">
            <FileText className="h-4 w-4 text-[#D8B46A] sm:h-5 sm:w-5" />
            <p className="mt-3 text-[9px] uppercase tracking-wide text-[#6B1F2A]/55 sm:mt-4 sm:text-[10px]">
              {isRtl ? "الفواتير · القطع" : "Invoices · Units"}
            </p>
            <p className="mt-0.5 font-playfair text-lg font-black text-[#942E3A] sm:mt-1 sm:text-2xl">
              {formatNumber(supplier.invoices.length)} · {formatNumber(totalUnits)}
            </p>
          </div>

          <div className="rounded-2xl border border-[#D8B46A]/35 bg-[#fff7df] p-3.5 sm:rounded-3xl sm:p-5">
            <p className="text-[9px] uppercase tracking-wide text-[#6B1F2A]/55 sm:text-[10px]">
              {isRtl ? "إجمالي المشتريات" : "Total purchases"}
            </p>
            <p className="mt-3 font-playfair text-base font-black text-[#942E3A] sm:mt-4 sm:text-xl">
              {formatPrice(totalPurchases)}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 sm:rounded-3xl sm:p-5">
            <p className="text-[9px] uppercase tracking-wide text-emerald-800/75 sm:text-[10px]">
              {isRtl ? "المدفوع للتاجر" : "Total paid"}
            </p>
            <p className="mt-2 font-playfair text-base font-black text-emerald-800 sm:mt-3 sm:text-xl">
              {formatPrice(totalPaid)}
            </p>
          </div>

          <div
            className={`rounded-2xl border p-3.5 sm:rounded-3xl sm:p-5 ${
              totalRemaining > 0.005
                ? "border-rose-300 bg-rose-50"
                : "border-emerald-200 bg-white"
            }`}
          >
            <p className="text-[9px] font-bold uppercase tracking-wide text-[#6B1F2A]/65 sm:text-[10px]">
              {isRtl ? "المتبقي عليك للتاجر" : "Remaining debt"}
            </p>
            <p
              className={`mt-2 font-playfair text-base font-black sm:mt-3 sm:text-xl ${
                totalRemaining > 0.005 ? "text-rose-700" : "text-emerald-700"
              }`}
            >
              {formatPrice(totalRemaining)}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 shadow-xs sm:rounded-3xl sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#D8B46A]" />
            <h2 className="font-playfair text-base font-bold sm:text-xl">
              {isRtl ? "فواتير المورد" : "Supplier invoices"}
            </h2>
          </div>
          <Link
            href="/admin/suppliers/invoices/new"
            className="inline-flex items-center gap-1 rounded-xl bg-[#942E3A] px-3 py-1.5 text-[10px] font-bold text-[#FFF9EB] sm:px-3 sm:py-2"
          >
            <Plus className="h-3.5 w-3.5 text-[#D8B46A]" />
            <span>{isRtl ? "فاتورة جديدة" : "New invoice"}</span>
          </Link>
        </div>

        <div className="mt-3 space-y-2 sm:mt-4">
          {supplier.invoices.length ? (
            supplier.invoices.map((invoice) => {
              const remaining = Math.max(0, invoice.total - invoice.amountPaid);
              const isPaid = remaining <= 0.005;
              const isUnpaid = invoice.amountPaid <= 0.005 && !isPaid;

              return (
                <Link
                  href={`/admin/suppliers/invoices/${invoice.id}`}
                  key={invoice.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#942E3A]/10 p-3 transition hover:border-[#D8B46A] sm:rounded-2xl sm:p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-[#942E3A] sm:text-sm">
                        {invoice.invoiceNumber}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                          isPaid
                            ? "bg-emerald-100 text-emerald-800"
                            : isUnpaid
                              ? "bg-rose-100 text-rose-800"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {isPaid
                          ? (isRtl ? "مسددة" : "Paid")
                          : isUnpaid
                            ? (isRtl ? "آجل" : "Deferred")
                            : (isRtl ? "جزئي" : "Partial")}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#6B1F2A]/60">
                      <span>{formatDate(invoice.invoiceDate)}</span>{" "}
                      · {formatNumber(invoice.itemCount)} {isRtl ? "منتج" : "products"}
                    </p>
                    {!isPaid && (
                      <p className="mt-1 text-[10px] font-bold text-rose-700">
                        {isRtl
                          ? `مدفوع ${formatPrice(invoice.amountPaid)} من ${formatPrice(invoice.total)} · متبقي ${formatPrice(remaining)}`
                          : `Paid ${formatPrice(invoice.amountPaid)} of ${formatPrice(invoice.total)} · Due ${formatPrice(remaining)}`}
                      </p>
                    )}
                  </div>
                  <div className={isRtl ? "text-left" : "text-right"}>
                    <p className="font-playfair text-sm font-bold text-[#942E3A] sm:text-lg">
                      {formatPrice(invoice.total)}
                    </p>
                  </div>
                </Link>
              );
            })
          ) : (
            <p className="py-8 text-center text-xs text-[#6B1F2A]/60">
              {isRtl ? "لا توجد فواتير لهذا المورد حتى الآن." : "No invoices for this supplier yet."}
            </p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 shadow-xs sm:rounded-3xl sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-[#D8B46A]" />
            <h2 className="font-playfair text-base font-bold sm:text-xl">
              {isRtl ? "سجل دفعات السداد" : "Payment history"}
            </h2>
          </div>
          {totalRemaining > 0.005 && (
            <button
              type="button"
              onClick={openPaymentModal}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-[10px] font-bold text-white transition hover:bg-emerald-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isRtl ? "إضافة دفعة" : "Add payment"}</span>
            </button>
          )}
        </div>

        <div className="mt-3 space-y-2 sm:mt-4">
          {supplier.payments.length ? (
            supplier.payments.map((payment) => (
              <div
                key={payment.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#942E3A]/10 bg-[#FFF9EB]/45 p-3 text-xs sm:rounded-2xl sm:p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-playfair text-sm font-black text-emerald-800">
                      {formatPrice(payment.amount)}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#942E3A] border border-[#D8B46A]/40">
                      {isRtl
                        ? ACCOUNT_LABELS_AR[payment.paymentAccount] || payment.paymentAccount
                        : ACCOUNT_LABELS_EN[payment.paymentAccount] || payment.paymentAccount}
                    </span>
                    <span className="text-[10px] text-[#6B1F2A]/60">
                      {formatDate(payment.date)}
                    </span>
                  </div>
                  {payment.allocations.length > 0 && (
                    <p className="text-[10px] text-[#6B1F2A]/75">
                      {isRtl ? "تم توزيعها على: " : "Applied to: "}
                      {payment.allocations
                        .map((a) => `${a.invoiceNumber || a.invoiceId} (${formatPrice(a.amount)})`)
                        .join(" · ")}
                    </p>
                  )}
                  {payment.notes && (
                    <p className="text-[10px] text-[#6B1F2A]/60">{payment.notes}</p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDeletePayment(payment.id)}
                  title={isRtl ? "حذف الدفعة" : "Delete payment"}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          ) : (
            <p className="py-6 text-center text-xs text-[#6B1F2A]/60">
              {isRtl ? "لا توجد دفعات سداد مسجلة على الحساب حتى الآن." : "No supplier payments recorded yet."}
            </p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 shadow-xs sm:rounded-3xl sm:p-7">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-[#D8B46A]" />
          <h2 className="font-playfair text-base font-bold sm:text-xl">
            {isRtl ? "كتالوج المنتجات المرتبطة" : "Linked product catalog"}
          </h2>
        </div>
        <div className="mt-3 grid gap-2 sm:mt-4 sm:grid-cols-2">
          {supplier.products.length ? (
            supplier.products.map((product) => (
              <Link
                key={product.id}
                href={`/admin/products/${product.id}`}
                className="flex items-center justify-between rounded-xl bg-[#FFF9EB] px-3.5 py-2.5 text-xs sm:rounded-2xl sm:px-4 sm:py-3"
              >
                <span className="font-bold text-[#942E3A] truncate">
                  {product.name}
                </span>
                <span className={`text-[10px] sm:text-xs text-[#6B1F2A]/60 shrink-0 ${isRtl ? "mr-2" : "ml-2"}`}>
                  {formatNumber(product.stock)} {isRtl ? "في المخزون" : "in stock"}
                </span>
              </Link>
            ))
          ) : (
            <p className="py-6 text-center text-xs text-[#6B1F2A]/60">
              {isRtl ? "لا توجد منتجات مرتبطة بهذا المورد حتى الآن." : "No products linked yet."}
            </p>
          )}
        </div>
      </section>

      {paymentModalOpen && (
        <div
          dir={isRtl ? "rtl" : "ltr"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#8B7CC7]/45 p-4 backdrop-blur-[2px] text-start"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPaymentModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#942E3A]/10 pb-3">
              <div>
                <h3 className="font-playfair text-base font-bold text-[#942E3A]">
                  {isRtl ? `تسجيل دفعة سداد — ${supplier.name}` : `Record payment — ${supplier.name}`}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#6B1F2A]/70">
                  {isRtl ? "يتم توزيع المبلغ تلقائياً على أقدم فواتير مفتوحة." : "Automatically applied to oldest open invoices (FIFO)."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="text-[#6B1F2A]/60 hover:text-[#942E3A] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs">
              <span className="font-bold text-rose-800">{isRtl ? "إجمالي المتبقي عليك:" : "Total remaining debt:"}</span>
              <strong className="font-playfair text-base font-black text-rose-700">{formatPrice(totalRemaining)}</strong>
            </div>

            {payError && (
              <div className="rounded-lg bg-red-50 p-2.5 text-xs font-bold text-red-700">
                {payError}
              </div>
            )}

            <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-bold text-[#6B1F2A]">
                    {isRtl ? "المبلغ المدفوع (EGP) *" : "Payment amount (EGP) *"}
                  </label>
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(Number(totalRemaining.toFixed(2))))}
                    className="rounded-md bg-[#FFF9EB] px-2 py-0.5 text-[10px] font-bold text-[#942E3A] border border-[#D8B46A]/50 hover:bg-[#F2DFC0] cursor-pointer"
                  >
                    {isRtl ? "سداد المتبقي بالكامل" : "Pay full balance"}
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={totalRemaining}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs font-bold text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "التاريخ" : "Date"}</label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "الخصم من حساب" : "Payment account"}</label>
                  <select
                    value={payAccount}
                    onChange={(e) => setPayAccount(e.target.value as "cash" | "instapay_visa" | "wallet")}
                    className="w-full rounded-xl border border-[#942E3A]/20 bg-white p-2.5 text-xs font-bold text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  >
                    <option value="cash">{isRtl ? "الرصيد النقدي" : "Cash on Hand"}</option>
                    <option value="instapay_visa">{isRtl ? "إنستا باي / فيزا" : "InstaPay / Visa"}</option>
                    <option value="wallet">{isRtl ? "المحافظ الإلكترونية" : "E-Wallets"}</option>
                  </select>
                </div>
              </div>

              {fifoPreview.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 space-y-1">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isRtl ? "توزيع الدفعة على أقدم الفواتير:" : "FIFO invoice allocation preview:"}</span>
                  </p>
                  {fifoPreview.map((item) => (
                    <div key={item.invoiceId} className="flex items-center justify-between text-[11px] text-[#6B1F2A]">
                      <span className="font-bold text-[#942E3A]">{item.invoiceNumber}</span>
                      <span>
                        + {formatPrice(item.applied)}{" "}
                        <span className="text-[10px] text-[#6B1F2A]/65">
                          ({item.remainingAfter <= 0.005 ? (isRtl ? "تكتمل" : "settled") : (isRtl ? `يتبقى ${formatPrice(item.remainingAfter)}` : `${formatPrice(item.remainingAfter)} left`)})
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "ملاحظات (اختياري)" : "Notes (optional)"}</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder={isRtl ? "مثلاً: تحويل إنستاباي أو دفعة نقدية..." : "e.g., InstaPay transfer..."}
                  className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  disabled={isPending}
                  className="rounded-xl border border-[#942E3A]/15 bg-white px-4 py-2 text-xs font-bold text-[#942E3A] cursor-pointer"
                >
                  {isRtl ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={isPending || !payAmount || Number(payAmount) <= 0}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {isPending ? (isRtl ? "جاري الحفظ..." : "Saving...") : (isRtl ? "تأكيد الدفعة" : "Confirm payment")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
