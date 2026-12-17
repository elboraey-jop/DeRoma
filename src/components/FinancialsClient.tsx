"use client";

import { useState, useTransition, useMemo } from "react";
import { formatCurrency } from "@/lib/utils";
import {
  DollarSign,
  TrendingUp,
  Wallet,
  Building2,
  CreditCard,
  PlusCircle,
  Trash2,
  CalendarDays,
  ShoppingBag,
  Package,
  ArrowUpRight,
  ShieldCheck,
  Receipt,
  PiggyBank,
  CheckCircle2,
  X,
  Tag,
  ArrowRightLeft,
  PieChart,
  BarChart3,
  Search,
  SlidersHorizontal,
  AlertTriangle,
  Sparkles,
  Calculator,
  Activity,
  Eye,
  Lock,
  Unlock,
  Clock,
  Edit3,
  ChevronDown,
  Check,
  Layers,
  FileText,
} from "lucide-react";
import {
  createExpenseAction,
  updateExpenseAction,
  deleteExpenseAction,
  createTransferAction,
} from "@/app/admin/financials/actions";
import { recordSupplierPaymentAction } from "@/app/admin/suppliers/actions";
import { toast } from "@/lib/toast";
import AdminDailyLogDatePicker, { DatePreset } from "@/components/AdminDailyLogDatePicker";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdminI18n } from "@/providers/AdminI18nContext";

interface ExpenseItem {
  id: string;
  type?: string;
  title: string;
  amount: number;
  category: string;
  paymentAccount: string;
  date: string;
  notes: string | null;
  isPurchaseInvoice?: boolean;
  invoiceTotal?: number;
  invoiceStatus?: string;
  invoiceId?: string;
  isOrderIncome?: boolean;
  orderId?: string;
}

interface SupplierPaymentRecord {
  id: string;
  supplierId: string;
  amount: number;
  paymentAccount: string;
  date: string;
}

interface SupplierDebtSummaryItem {
  id: string;
  name: string;
  totalPurchases: number;
  totalPaid: number;
  totalRemaining: number;
  openInvoicesCount: number;
  openInvoices: Array<{
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    total: number;
    amountPaid: number;
    remaining: number;
  }>;
}

interface TransferItem {
  id: string;
  fromAccount: string;
  toAccount: string;
  amount: number;
  fee?: number;
  notes: string | null;
  date: string;
}


interface OrderProfitItem {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
  paymentMethod: string;
  totalPrice: number;
  itemsCost: number;
  discountAmount: number;
  orderProfit: number;
  profitMargin: number;
  createdAt: string;
}

interface FinancialsClientProps {
  timeRange: {
    preset: DatePreset;
    startDate: string;
    endDate: string;
  };
  summary: {
    totalSales: number;
    totalCOGS: number;
    totalDiscounts: number;
    totalExpenses: number;
    grossProfit: number;
    grossMarginPct: number;
    netProfit: number;
    profitMargin: number;
    deliveredOrdersCount: number;
    allOrdersCount: number;
    avgOrderValue: number;
    avgProfitPerOrder: number;
  };
  inventoryStats: {
    totalItemsInStock: number;
    stockWholesaleValue: number;
    stockRetailValue: number;
    projectedProfit: number;
    lowStockItemsCount: number;
    lowStockReplenishmentCost: number;
  };
  paymentAccounts: {
    cashOnHand: number;
    instapayVisa: number;
    wallet: number;
    totalLiquidity: number;
    cashSales: number;
    instapaySales: number;
    walletSales: number;
  };
  expensesByCategory: Record<string, number>;
  expenses: ExpenseItem[];
  transfers: TransferItem[];
  ordersProfit: OrderProfitItem[];
  allOrdersSummary: Array<{
    status: string;
    subtotalPrice: number;
    discountAmount: number;
    createdAt: string;
  }>;
  purchaseInvoicesSummary: Array<{
    invoiceDate: string;
    subtotal: number;
    shippingCost: number;
    discount: number;
    total: number;
  }>;
  supplierPayments?: SupplierPaymentRecord[];
  suppliersDebtSummary?: SupplierDebtSummaryItem[];
}

type FinancialTab = "overview" | "pnl" | "expenses" | "orders" | "forecasting";
type FinancialDateFilter = { preset: DatePreset; startDate: string; endDate: string };

const CATEGORY_LABELS: Record<string, string> = {
  marketing: "Marketing & Ads",
  shipping_ops: "Logistics & Shipping",
  packaging: "Bags & Packaging",
  utilities: "Utilities & Bills",
  salaries: "Salaries & Commissions",
  purchase_invoice: "Purchase Invoices",
  order_sales: "Order Sales",
  other: "Other Expenses",
  capital: "Capital / Investment",
  external_profit: "External Profits",
  supplier_refund: "Supplier Refunds",
  other_income: "Other Income",
};

const CATEGORY_LABELS_AR: Record<string, string> = {
  marketing: "تسويق وإعلانات",
  shipping_ops: "الخدمات اللوجستية والشحن",
  packaging: "مواد التغليف",
  utilities: "خدمات ومرافق",
  salaries: "رواتب وعمولات",
  purchase_invoice: "فواتير شراء وتوريد",
  order_sales: "مبيعات الطلبات",
  other: "مصروفات أخرى",
  capital: "رأس مال / استثمارات",
  external_profit: "أرباح خارجية",
  supplier_refund: "استرداد من المورد",
  other_income: "إيرادات أخرى",
};

const ACCOUNT_LABELS: Record<string, string> = {
  cash: "Cash on Hand",
  instapay_visa: "InstaPay / Visa",
  wallet: "E-Wallets",
  bank: "Bank Account",
};

const ACCOUNT_LABELS_AR: Record<string, string> = {
  cash: "الرصيد النقدي",
  instapay_visa: "إنستا باي / فيزا",
  wallet: "المحافظ الإلكترونية",
  bank: "الحساب البنكي",
};

const getCategoryLabel = (category: string, isRtl: boolean): string => {
  if (isRtl) {
    return CATEGORY_LABELS_AR[category] || category;
  }
  return CATEGORY_LABELS[category] || category.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

const getAccountLabel = (account: string, isRtl: boolean): string => {
  if (isRtl) {
    return ACCOUNT_LABELS_AR[account] || account;
  }
  return ACCOUNT_LABELS[account] || account.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

export default function FinancialsClient({
  timeRange,
  summary: _initialSummary,
  inventoryStats,
  paymentAccounts: _initialPaymentAccounts,
  expensesByCategory: _initialExpensesByCategory,
  expenses: allExpenses,
  transfers: allTransfers,
  ordersProfit: allOrdersProfit,
  allOrdersSummary,
  purchaseInvoicesSummary,
  supplierPayments = [],
  suppliersDebtSummary = [],
}: FinancialsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<FinancialTab>("overview");

  const [tabDateFilters, setTabDateFilters] = useState<Record<FinancialTab, FinancialDateFilter>>(() => ({
    overview: timeRange,
    pnl: timeRange,
    expenses: timeRange,
    orders: timeRange,
    forecasting: timeRange,
  }));

  const activeDateFilter = tabDateFilters[activeTab];
  const isDateInFilter = (dateValue: string, filter: FinancialDateFilter) => {
    if (filter.preset === "all") return true;
    const date = dateValue.slice(0, 10);
    return date >= filter.startDate && date <= filter.endDate;
  };

  const ordersProfit = useMemo(
    () => allOrdersProfit.filter((order) => isDateInFilter(order.createdAt, activeDateFilter)),
    [allOrdersProfit, activeDateFilter],
  );
  const expenses = useMemo(
    () => allExpenses
      .filter((expense) => isDateInFilter(expense.date, activeDateFilter))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [allExpenses, activeDateFilter],
  );
  const transfers = useMemo(
    () => allTransfers.filter((transfer) => isDateInFilter(transfer.date, activeDateFilter)),
    [allTransfers, activeDateFilter],
  );

  const expensesByCategory = useMemo(() => {
    return expenses
      .filter((expense) => (expense.type || "expense") !== "income" && !expense.isPurchaseInvoice && expense.category !== "purchase_invoice")
      .reduce((acc, expense) => {
        acc[expense.category || "other"] = (acc[expense.category || "other"] || 0) + Number(expense.amount || 0);
        return acc;
      }, {} as Record<string, number>);
  }, [expenses]);

  const paymentAccounts = useMemo(() => {
    const cashSales = ordersProfit.reduce((sum, order) => sum + Number(order.totalPrice || 0), 0);
    const instapaySales = 0;
    const walletSales = 0;

    const accountIncomes = expenses
      .filter((expense) => expense.type === "income")
      .reduce((acc, expense) => {
        const account = expense.paymentAccount || "cash";
        acc[account] = (acc[account] || 0) + Number(expense.amount || 0);
        return acc;
      }, { cash: 0, instapay_visa: 0, wallet: 0 } as Record<string, number>);

    const accountExpenses = expenses
      .filter((expense) => (expense.type || "expense") !== "income" && !expense.isPurchaseInvoice && expense.category !== "purchase_invoice")
      .reduce((acc, expense) => {
        const account = expense.paymentAccount || "cash";
        acc[account] = (acc[account] || 0) + Number(expense.amount || 0);
        return acc;
      }, { cash: 0, instapay_visa: 0, wallet: 0 } as Record<string, number>);

    const accountPurchaseInvoices = expenses
      .filter((expense) => expense.isPurchaseInvoice || expense.category === "purchase_invoice")
      .reduce((acc, expense) => {
        const account = expense.paymentAccount || "cash";
        acc[account] = (acc[account] || 0) + Number(expense.amount || 0);
        return acc;
      }, { cash: 0, instapay_visa: 0, wallet: 0 } as Record<string, number>);

    supplierPayments
      .filter((sp) => isDateInFilter(sp.date, activeDateFilter))
      .forEach((sp) => {
        const acct = sp.paymentAccount || "cash";
        if (acct !== "cash") {
          const amt = Number(sp.amount || 0);
          accountPurchaseInvoices.cash -= amt;
          accountPurchaseInvoices[acct] = (accountPurchaseInvoices[acct] || 0) + amt;
        }
      });

    const transferAdjustments = transfers.reduce((acc, transfer) => {
      const amount = Number(transfer.amount || 0);
      const fee = Number(transfer.fee || 0);
      if (transfer.fromAccount in acc) acc[transfer.fromAccount] -= amount + fee;
      if (transfer.toAccount in acc) acc[transfer.toAccount] += amount;
      return acc;
    }, { cash: 0, instapay_visa: 0, wallet: 0 } as Record<string, number>);

    const cashOnHand =
      cashSales +
      accountIncomes.cash -
      accountExpenses.cash -
      accountPurchaseInvoices.cash +
      transferAdjustments.cash;
    const instapayVisa =
      instapaySales +
      accountIncomes.instapay_visa -
      accountExpenses.instapay_visa -
      accountPurchaseInvoices.instapay_visa +
      transferAdjustments.instapay_visa;
    const wallet =
      walletSales +
      accountIncomes.wallet -
      accountExpenses.wallet -
      accountPurchaseInvoices.wallet +
      transferAdjustments.wallet;

    return {
      cashOnHand,
      instapayVisa,
      wallet,
      totalLiquidity: cashOnHand + instapayVisa + wallet,
      cashSales,
      instapaySales,
      walletSales,
    };
  }, [ordersProfit, expenses, transfers, supplierPayments, activeDateFilter]);

  const summary = useMemo(() => {
    const totalSales = ordersProfit.reduce((sum, order) => sum + Number(order.totalPrice || 0), 0);
    const totalCOGS = ordersProfit.reduce((sum, order) => sum + Number(order.itemsCost || 0), 0);
    const totalDiscounts = ordersProfit.reduce((sum, order) => sum + Number(order.discountAmount || 0), 0);
    const totalExpenses = expenses
      .filter((expense) => (expense.type || "expense") !== "income" && !expense.isPurchaseInvoice && expense.category !== "purchase_invoice")
      .reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
    const transferFees = transfers.reduce((sum, transfer) => sum + Number(transfer.fee || 0), 0);
    const grossProfit = totalSales - totalCOGS;
    const netProfit = grossProfit - totalExpenses - transferFees;
    const orderCount = ordersProfit.length;
    return {
      totalSales,
      totalCOGS,
      totalDiscounts,
      totalExpenses,
      grossProfit,
      grossMarginPct: totalSales > 0 ? Math.round((grossProfit / totalSales) * 100) : 0,
      netProfit,
      profitMargin: totalSales > 0 ? Math.round((netProfit / totalSales) * 100) : 0,
      deliveredOrdersCount: ordersProfit.filter((order) => order.status === "delivered").length,
      allOrdersCount: orderCount,
      avgOrderValue: orderCount ? Math.round(totalSales / orderCount) : 0,
      avgProfitPerOrder: orderCount ? Math.round(grossProfit / orderCount) : 0,
    };
  }, [ordersProfit, expenses, transfers]);

  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);

  const [expenseSearch, setExpenseSearch] = useState("");
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState("all");

  const [orderSearch, setOrderSearch] = useState("");

  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);
  const [modalTransactionType, setModalTransactionType] = useState<"expense" | "income" | "supplier_payment">("expense");
  const [typeFilter, setTypeFilter] = useState<"all" | "expense" | "income" | "purchase">("all");

  const sortedSuppliersDebt = useMemo(() => {
    return [...suppliersDebtSummary].sort((a, b) => {
      if (b.totalRemaining !== a.totalRemaining) return b.totalRemaining - a.totalRemaining;
      return a.name.localeCompare(b.name);
    });
  }, [suppliersDebtSummary]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(() => {
    const firstWithDebt = suppliersDebtSummary.find((s) => s.totalRemaining > 0.005);
    return firstWithDebt?.id || suppliersDebtSummary[0]?.id || "";
  });
  const [supplierPayAmount, setSupplierPayAmount] = useState("");
  const [supplierPayDate, setSupplierPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [supplierPayNotes, setSupplierPayNotes] = useState("");
  const selectedSupplierDebt = useMemo(
    () => sortedSuppliersDebt.find((s) => s.id === selectedSupplierId) || null,
    [sortedSuppliersDebt, selectedSupplierId],
  );
  const supplierFifoPreview = useMemo(() => {
    if (!selectedSupplierDebt) return [];
    let rem = Math.min(Number(supplierPayAmount) || 0, selectedSupplierDebt.totalRemaining);
    if (rem <= 0) return [];
    const list: Array<{ invoiceId: string; invoiceNumber: string; applied: number; remainingAfter: number }> = [];
    for (const inv of selectedSupplierDebt.openInvoices) {
      if (rem <= 0.005) break;
      const applied = Math.min(rem, inv.remaining);
      list.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        applied,
        remainingAfter: Math.max(0, inv.remaining - applied),
      });
      rem = Math.max(0, rem - applied);
    }
    return list;
  }, [selectedSupplierDebt, supplierPayAmount]);

  const [isCategoryFilterDropdownOpen, setIsCategoryFilterDropdownOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState("other");
  const [isModalCategoryDropdownOpen, setIsModalCategoryDropdownOpen] = useState(false);
  const [modalPaymentAccount, setModalPaymentAccount] = useState("cash");
  const [isModalAccountDropdownOpen, setIsModalAccountDropdownOpen] = useState(false);

  // Card-specific Date Filters
  const [salesCardFilter, setSalesCardFilter] = useState<{
    preset: DatePreset;
    startDate: string;
    endDate: string;
  }>({
    preset: "all",
    startDate: "",
    endDate: "",
  });

  const [profitCardFilter, setProfitCardFilter] = useState<{
    preset: DatePreset;
    startDate: string;
    endDate: string;
  }>({
    preset: "all",
    startDate: "",
    endDate: "",
  });

  // Card 1: Sales Treasury calculations based on salesCardFilter
  const salesCardData = useMemo(() => {
    if (salesCardFilter.preset === "all" || (!salesCardFilter.startDate && !salesCardFilter.endDate)) {
      return {
        totalSales: summary.totalSales,
        deliveredOrdersCount: summary.deliveredOrdersCount,
      };
    }

    const start = salesCardFilter.startDate;
    const end = salesCardFilter.endDate;

    const filteredOrders = ordersProfit.filter((o) => {
      if (o.status !== "delivered") return false;
      const orderDate = o.createdAt.split("T")[0];
      if (start && orderDate < start) return false;
      if (end && orderDate > end) return false;
      return true;
    });

    const totalSales = filteredOrders.reduce((sum, o) => sum + Number(o.totalPrice || 0), 0);
    const deliveredOrdersCount = filteredOrders.length;

    return { totalSales, deliveredOrdersCount };
  }, [salesCardFilter, ordersProfit, summary.totalSales, summary.deliveredOrdersCount]);

  // Card 2: Net Profit Treasury calculations based on profitCardFilter
  const profitCardData = useMemo(() => {
    if (profitCardFilter.preset === "all" || (!profitCardFilter.startDate && !profitCardFilter.endDate)) {
      return {
        netProfit: summary.netProfit,
        profitMargin: summary.profitMargin,
      };
    }

    const start = profitCardFilter.startDate;
    const end = profitCardFilter.endDate;

    const filteredOrders = ordersProfit.filter((o) => {
      const orderDate = o.createdAt.split("T")[0];
      if (start && orderDate < start) return false;
      if (end && orderDate > end) return false;
      return true;
    });

    const filteredSalesTotal = filteredOrders.reduce((sum, o) => sum + Number(o.totalPrice || 0), 0);
    const filteredOrdersProfit = filteredOrders.reduce((sum, o) => sum + Number(o.orderProfit || 0), 0);

    const filteredExpenses = expenses.filter((e) => {
      if (e.type === "income" || e.category === "purchase_invoice" || e.isPurchaseInvoice) return false;
      const expDate = e.date.split("T")[0];
      if (start && expDate < start) return false;
      if (end && expDate > end) return false;
      return true;
    });

    const filteredExpensesTotal = filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const filteredTransferFees = transfers
      .filter((tr) => {
        const trDate = tr.date.split("T")[0];
        if (start && trDate < start) return false;
        if (end && trDate > end) return false;
        return true;
      })
      .reduce((sum, tr) => sum + Number(tr.fee || 0), 0);
    const netProfit = filteredOrdersProfit - filteredExpensesTotal - filteredTransferFees;
    const profitMargin = filteredSalesTotal > 0 ? Math.round((netProfit / filteredSalesTotal) * 100) : 0;

    return { netProfit, profitMargin };
  }, [profitCardFilter, ordersProfit, expenses, transfers, summary.netProfit, summary.profitMargin]);

  const openEditExpenseModal = (expense: ExpenseItem) => {
    setEditingExpense(expense);
    setModalCategory(expense.category);
    setModalPaymentAccount(expense.paymentAccount);
    setModalTransactionType((expense.type || "expense") as "expense" | "income");
    setErrorMsg(null);
  };

  const openAddExpenseModal = () => {
    setEditingExpense(null);
    setModalTransactionType("expense");
    setModalCategory("other");
    setModalPaymentAccount("cash");
    const firstWithDebt = sortedSuppliersDebt.find((s) => s.totalRemaining > 0.005);
    setSelectedSupplierId(firstWithDebt?.id || sortedSuppliersDebt[0]?.id || "");
    setSupplierPayAmount("");
    setSupplierPayDate(new Date().toISOString().slice(0, 10));
    setSupplierPayNotes("");
    setErrorMsg(null);
    setIsAddExpenseOpen(true);
  };

  const handleAddSupplierPayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedSupplierDebt) {
      setErrorMsg(isRtl ? "يرجى اختيار المورد." : "Please select a supplier.");
      return;
    }
    const amt = Number(supplierPayAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg(isRtl ? "يرجى إدخال مبلغ صحيح أكبر من صفر." : "Enter a valid positive amount.");
      return;
    }
    if (amt > selectedSupplierDebt.totalRemaining + 0.01) {
      setErrorMsg(
        isRtl
          ? `المبلغ أكبر من إجمالي المتبقي للتاجر (${formatCurrency(selectedSupplierDebt.totalRemaining)}).`
          : `Amount exceeds remaining debt (${formatCurrency(selectedSupplierDebt.totalRemaining)}).`,
      );
      return;
    }

    const formData = new FormData();
    formData.set("supplierId", selectedSupplierDebt.id);
    formData.set("amount", String(amt));
    formData.set("paymentAccount", modalPaymentAccount);
    formData.set("date", supplierPayDate);
    formData.set("notes", supplierPayNotes.trim());

    startTransition(async () => {
      try {
        await recordSupplierPaymentAction(formData);
        toast.success(isRtl ? "تم تسجيل سداد التاجر وتوزيعه على أقدم الفواتير!" : "Supplier payment recorded!");
        setIsAddExpenseOpen(false);
        setSupplierPayAmount("");
        setSupplierPayNotes("");
        router.refresh();
      } catch (err: any) {
        setErrorMsg(err?.message || (isRtl ? "تعذر تسجيل الدفعة." : "Failed to record supplier payment."));
      }
    });
  };

  const handleAddExpense = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        await createExpenseAction(formData);
        setIsAddExpenseOpen(false);
        form.reset();
      } catch (err: any) {
        setErrorMsg(err.message || (isRtl ? "تعذر حفظ المصروف." : "Failed to save expense."));
      }
    });
  };

  const handleUpdateExpense = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingExpense) return;
    setErrorMsg(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        await updateExpenseAction(editingExpense.id, formData);
        setEditingExpense(null);
      } catch (err: any) {
        setErrorMsg(err.message || (isRtl ? "تعذر تعديل الحركة المالية." : "Failed to update transaction."));
      }
    });
  };

  const handleCreateTransfer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    const form = e.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        await createTransferAction(formData);
        setIsTransferOpen(false);
        form.reset();
      } catch (err: any) {
        setErrorMsg(err.message || (isRtl ? "تعذر تنفيذ التحويل." : "Failed to process transfer."));
      }
    });
  };

  const handleDeleteExpense = (id: string) => {
    if (!confirm(isRtl ? "هل أنت متأكد من حذف هذا المصروف؟" : "Are you sure you want to delete this expense entry?")) return;
    startTransition(async () => {
      try {
        await deleteExpenseAction(id);
        toast.success(isRtl ? "تم حذف المصروف بنجاح!" : "Expense deleted successfully!");
      } catch (err: any) {
        toast.error(err.message || (isRtl ? "تعذر حذف المصروف." : "Failed to delete expense."));
      }
    });
  };

  const { lang, t, formatPrice, formatNumber } = useAdminI18n();
  const isRtl = lang === "ar";

  const totalManualIncome = expenses
    .filter((e) => e.type === "income")
    .reduce((sum, e) => sum + e.amount, 0);

  const totalIncome = summary.totalSales + totalManualIncome;

  const totalPurchaseInvoices = expenses
    .filter((e) => e.category === "purchase_invoice" || e.isPurchaseInvoice)
    .reduce((sum, e) => sum + e.amount, 0);

  const totalOperatingExpenses = expenses
    .filter((e) => (e.type || "expense") === "expense" && e.category !== "purchase_invoice" && !e.isPurchaseInvoice)
    .reduce((sum, e) => sum + e.amount, 0);

  // summary.totalSales is net sales after discounts.
  const netOperatingProfit = summary.totalSales - summary.totalCOGS - totalOperatingExpenses;
  const grossSalesBeforeDiscounts = summary.totalSales + summary.totalDiscounts;

  // Live vault balance (all income including orders - operating expenses - purchase invoices)
  const liveVaultBalance =
    totalIncome - totalOperatingExpenses - totalPurchaseInvoices;

  const ledgerTransactions = useMemo<ExpenseItem[]>(() => {
    const orderEntries: ExpenseItem[] = ordersProfit.map((order) => ({
      id: `order-${order.id}`,
      type: "income",
      title: isRtl ? `مبيعات طلب ${order.orderNumber}` : `Order ${order.orderNumber} Sales`,
      amount: Number(order.totalPrice || 0),
      category: "order_sales",
      paymentAccount: "cash",
      date: order.createdAt,
      notes: order.customerName || null,
      isOrderIncome: true,
      orderId: order.id,
    }));

    return [...expenses, ...orderEntries].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [expenses, ordersProfit, isRtl]);

  // Filtered Expenses & Income Transactions
  const filteredExpenses = ledgerTransactions.filter((exp) => {
    const expType = exp.type || "expense";
    const isPurchase = exp.category === "purchase_invoice" || Boolean(exp.isPurchaseInvoice);
    const matchesType =
      typeFilter === "all"
        ? true
        : typeFilter === "purchase"
          ? isPurchase
          : typeFilter === "expense"
            ? expType === "expense" && !isPurchase
            : expType === "income";
    const matchesCategory = expenseCategoryFilter === "all" || exp.category === expenseCategoryFilter;
    const matchesSearch =
      exp.title.toLowerCase().includes(expenseSearch.toLowerCase()) ||
      (exp.notes && exp.notes.toLowerCase().includes(expenseSearch.toLowerCase()));
    return matchesType && matchesCategory && matchesSearch;
  });

  const filteredOrders = ordersProfit.filter((ord) => {
    return (
      ord.orderNumber.toLowerCase().includes(orderSearch.toLowerCase()) ||
      ord.customerName.toLowerCase().includes(orderSearch.toLowerCase())
    );
  });

  const exportDateLabel = activeDateFilter.preset === "all"
    ? (isRtl ? "كل الفترات" : "All periods")
    : `${activeDateFilter.startDate || "..."} - ${activeDateFilter.endDate || "..."}`;

  const exportFileDate = activeDateFilter.preset === "all"
    ? "all-periods"
    : `${activeDateFilter.startDate || "start"}-to-${activeDateFilter.endDate || "end"}`;

  // 5 Handwritten Accounting Equations (Periodic Income Statement)
  const accountingEquations = useMemo(() => {
    const ordersInRange = allOrdersSummary.filter((o) => isDateInFilter(o.createdAt, activeDateFilter));
    const delivered = ordersInRange.filter((o) => o.status === "delivered");
    const returnedOrCancelled = ordersInRange.filter((o) => o.status === "returned" || o.status === "cancelled");

    const deliveredSubtotal = delivered.reduce((s, o) => s + Number(o.subtotalPrice || 0), 0);
    const salesReturns = returnedOrCancelled.reduce((s, o) => s + Number(o.subtotalPrice || 0), 0);
    const grossSalesWithReturns = deliveredSubtotal + salesReturns;
    const allowedDiscount = delivered.reduce((s, o) => s + Number(o.discountAmount || 0), 0);
    const netSales = Math.max(0, grossSalesWithReturns - salesReturns - allowedDiscount);

    const invoicesInRange = purchaseInvoicesSummary.filter((pi) => isDateInFilter(pi.invoiceDate, activeDateFilter));
    const purchasesBase = invoicesInRange.reduce((s, pi) => s + Math.max(0, Number(pi.subtotal || 0) - Number(pi.discount || 0)), 0);
    const purchasesShipping = invoicesInRange.reduce((s, pi) => s + Number(pi.shippingCost || 0), 0);
    const purchaseReturns = expenses
      .filter((e) => e.category === "supplier_refund")
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const netPurchases = Math.max(0, purchasesBase + purchasesShipping - purchaseReturns);

    const openingInventory = 0;
    const endingInventory = inventoryStats.stockWholesaleValue;
    const periodicCOGS = openingInventory + netPurchases - endingInventory;

    const grossProfit = netSales - periodicCOGS;
    const totalOpEx = expenses
      .filter((e) => (e.type || "expense") !== "income" && !e.isPurchaseInvoice && e.category !== "purchase_invoice")
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const netProfit = grossProfit - totalOpEx;

    return {
      grossSalesWithReturns,
      salesReturns,
      allowedDiscount,
      netSales,
      purchasesBase,
      purchasesShipping,
      purchaseReturns,
      netPurchases,
      openingInventory,
      endingInventory,
      periodicCOGS,
      grossProfit,
      totalOpEx,
      netProfit,
    };
  }, [allOrdersSummary, purchaseInvoicesSummary, expenses, inventoryStats.stockWholesaleValue, activeDateFilter]);

  const exportTabTitles: Record<FinancialTab, string> = {
    overview: "Overview & Safes",
    pnl: "Profit & Loss",
    expenses: "Expenses & Income",
    orders: "Order Profitability",
    forecasting: "Forecasting",
  };

  const getExportRowsByTab = (tab: FinancialTab, rtl: boolean): Record<string, unknown>[] => {
    switch (tab) {
      case "expenses":
        return filteredExpenses.map((expense) => {
          const isPurchase = Boolean(expense.isPurchaseInvoice || expense.category === "purchase_invoice");
          const typeLabel = expense.type === "income"
            ? (rtl ? "إيراد" : "Income")
            : isPurchase
              ? (rtl ? "فاتورة شراء وتوريد" : "Purchase Invoice")
              : (rtl ? "مصروف" : "Expense");
          const categoryLabel = getCategoryLabel(expense.category, rtl);
          const accountLabel = getAccountLabel(expense.paymentAccount, rtl);

          if (rtl) {
            return {
              "التاريخ": expense.date.slice(0, 10),
              "النوع": typeLabel,
              "البيان": expense.title,
              "التصنيف": categoryLabel,
              "حساب الدفع": accountLabel,
              "المبلغ": Number(expense.amount || 0),
              "ملاحظات": expense.notes || "-",
            };
          }
          return {
            "Date": expense.date.slice(0, 10),
            "Type": typeLabel,
            "Description": expense.title,
            "Category": categoryLabel,
            "Payment Account": accountLabel,
            "Amount": Number(expense.amount || 0),
            "Notes": expense.notes || "-",
          };
        });

      case "overview":
        if (rtl) {
          return [
            { "المؤشر": "إجمالي المبيعات", "القيمة": summary.totalSales },
            { "المؤشر": "إجمالي السيولة", "القيمة": paymentAccounts.totalLiquidity },
            { "المؤشر": "الرصيد الفعلي بالخزينة", "القيمة": liveVaultBalance },
            { "المؤشر": "صافي الربح", "القيمة": summary.netProfit },
            { "المؤشر": "الرصيد النقدي", "القيمة": paymentAccounts.cashOnHand },
            { "المؤشر": "إنستا باي / فيزا", "القيمة": paymentAccounts.instapayVisa },
            { "المؤشر": "المحافظ الإلكترونية", "القيمة": paymentAccounts.wallet },
            { "المؤشر": "وحدات المخزون المتوفرة", "القيمة": inventoryStats.totalItemsInStock },
            { "المؤشر": "قيمة المخزون بسعر الجملة", "القيمة": inventoryStats.stockWholesaleValue },
            { "المؤشر": "قيمة المخزون بسعر البيع", "القيمة": inventoryStats.stockRetailValue },
          ];
        }
        return [
          { "Metric": "Total Sales", "Value": summary.totalSales },
          { "Metric": "Total Liquidity", "Value": paymentAccounts.totalLiquidity },
          { "Metric": "Live Vault Balance", "Value": liveVaultBalance },
          { "Metric": "Net Profit", "Value": summary.netProfit },
          { "Metric": "Cash on Hand", "Value": paymentAccounts.cashOnHand },
          { "Metric": "InstaPay / Visa", "Value": paymentAccounts.instapayVisa },
          { "Metric": "E-Wallets", "Value": paymentAccounts.wallet },
          { "Metric": "Stock Units", "Value": inventoryStats.totalItemsInStock },
          { "Metric": "Stock Wholesale Value", "Value": inventoryStats.stockWholesaleValue },
          { "Metric": "Stock Retail Value", "Value": inventoryStats.stockRetailValue },
        ];

      case "pnl":
        if (rtl) {
          return [
            { "البند": "إجمالي إيرادات المبيعات", "المبلغ": grossSalesBeforeDiscounts },
            { "البند": "الخصومات الترويجية", "المبلغ": summary.totalDiscounts },
            { "البند": "صافي إيرادات المبيعات", "المبلغ": summary.totalSales },
            { "البند": "تكلفة المنتجات المباعة (COGS)", "المبلغ": summary.totalCOGS },
            { "البند": "مجمل الربح", "المبلغ": summary.grossProfit },
            { "البند": "المصروفات التشغيلية", "المبلغ": summary.totalExpenses },
            { "البند": "صافي دخل النشاط", "المبلغ": summary.netProfit },
          ];
        }
        return [
          { "Line": "Gross Sales Revenue", "Amount": grossSalesBeforeDiscounts },
          { "Line": "Promotional Discounts", "Amount": summary.totalDiscounts },
          { "Line": "Net Sales Revenue", "Amount": summary.totalSales },
          { "Line": "COGS", "Amount": summary.totalCOGS },
          { "Line": "Gross Profit", "Amount": summary.grossProfit },
          { "Line": "Operating Expenses", "Amount": summary.totalExpenses },
          { "Line": "Net Operating Income", "Amount": summary.netProfit },
        ];

      case "orders": {
        const orderStatusMapAr: Record<string, string> = {
          pending: "قيد الانتظار",
          confirmed: "تم التأكيد",
          processing: "قيد التجهيز",
          shipped: "تم الشحن",
          delivered: "تم التوصيل",
          completed: "مكتمل",
          cancelled: "ملغي",
          returned: "مرتجع",
        };
        const paymentMethodMapAr: Record<string, string> = {
          cod: "الدفع عند الاستلام",
          cash: "كاش",
          instapay: "إنستا باي",
          card: "فيزا / بطاقة",
          visa: "فيزا",
          wallet: "محفظة إلكترونية",
          vodafone_cash: "فودافون كاش",
        };
        if (rtl) {
          return filteredOrders.map((order) => ({
            "التاريخ": new Date(order.createdAt).toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" }),
            "رقم الطلب": order.orderNumber,
            "العميل": order.customerName,
            "الحالة": orderStatusMapAr[order.status] || order.status,
            "طريقة الدفع": paymentMethodMapAr[order.paymentMethod] || order.paymentMethod,
            "صافي مبيعات الأوردر (بعد الخصم والشحن)": Number(order.totalPrice || 0),
            "جملة المنتج": Number(order.itemsCost || 0),
            "الخصم": Number(order.discountAmount || 0),
            "صافي الربح": Number(order.orderProfit || 0),
          }));
        }
        return filteredOrders.map((order) => ({
          "Date": new Date(order.createdAt).toLocaleDateString("en-CA"),
          "Order": order.orderNumber,
          "Customer": order.customerName,
          "Status": order.status,
          "Payment Method": order.paymentMethod,
          "Order Net Sales": Number(order.totalPrice || 0),
          "Product Cost": Number(order.itemsCost || 0),
          "Discount": Number(order.discountAmount || 0),
          "Net Profit": Number(order.orderProfit || 0),
        }));
      }

      case "forecasting":
        if (rtl) {
          return [
            { "المؤشر": "وحدات المخزون المتوفرة", "القيمة": inventoryStats.totalItemsInStock },
            { "المؤشر": "قيمة المخزون بسعر الجملة", "القيمة": inventoryStats.stockWholesaleValue },
            { "المؤشر": "قيمة المخزون بسعر البيع", "القيمة": inventoryStats.stockRetailValue },
            { "المؤشر": "الأرباح المتوقعة", "القيمة": inventoryStats.projectedProfit },
            { "المؤشر": "المنتجات قاربت على النفاد", "القيمة": inventoryStats.lowStockItemsCount },
            { "المؤشر": "تكلفة إعادة التوريد المطلوبة", "القيمة": inventoryStats.lowStockReplenishmentCost },
          ];
        }
        return [
          { "Metric": "Stock Units", "Value": inventoryStats.totalItemsInStock },
          { "Metric": "Wholesale Stock Value", "Value": inventoryStats.stockWholesaleValue },
          { "Metric": "Retail Stock Value", "Value": inventoryStats.stockRetailValue },
          { "Metric": "Projected Profit", "Value": inventoryStats.projectedProfit },
          { "Metric": "Low Stock Items", "Value": inventoryStats.lowStockItemsCount },
          { "Metric": "Replenishment Cost", "Value": inventoryStats.lowStockReplenishmentCost },
        ];
    }
  };

  const exportRowsByTab: Record<FinancialTab, Record<string, unknown>[]> = {
    overview: getExportRowsByTab("overview", isRtl),
    pnl: getExportRowsByTab("pnl", isRtl),
    expenses: getExportRowsByTab("expenses", isRtl),
    orders: getExportRowsByTab("orders", isRtl),
    forecasting: getExportRowsByTab("forecasting", isRtl),
  };

  /* Excel export removed by request.
  const handleExportExcel = async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "DeRoma Admin";
    workbook.lastModifiedBy = "DeRoma Admin";
    workbook.created = new Date();
    workbook.modified = new Date();
    workbook.properties.date1904 = false;

    const purple = "8B79C6";
    const darkPurple = "66568F";
    const gold = "D8B46A";
    const cream = "FFF9EB";
    const borderColor = "DCCFF5";
    const moneyFormat = '#,##0.00;[Red]-#,##0.00';

    const styleTitle = (cell: ExcelJS.Cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: purple } };
      cell.font = { name: "Aptos Display", size: 16, bold: true, color: { argb: "FFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
    };
    const styleHeader = (row: ExcelJS.Row) => {
      row.height = 26;
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: purple } };
        cell.font = { name: "Aptos", size: 11, bold: true, color: { argb: "FFFFFF" } };
        cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        cell.border = { bottom: { style: "medium", color: { argb: gold } } };
      });
    };
    const styleBody = (row: ExcelJS.Row, rowIndex: number) => {
      row.eachCell((cell) => {
        cell.font = { name: "Aptos", size: 10, color: { argb: darkPurple } };
        cell.alignment = { vertical: "middle", wrapText: true };
        cell.border = {
          bottom: { style: "hair", color: { argb: borderColor } },
        };
        if (rowIndex % 2 === 0) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FCFAFF" } };
        if (typeof cell.value === "number") cell.numFmt = moneyFormat;
      });
    };

    const info = workbook.addWorksheet("Report Info", { views: [{ showGridLines: false }] });
    info.columns = [{ width: 28 }, { width: 42 }, { width: 18 }, { width: 18 }];
    info.mergeCells("A1:D1");
    info.getCell("A1").value = `DeRoma Admin | ${exportTabTitles[activeTab]}`;
    styleTitle(info.getCell("A1"));
    info.getRow(1).height = 34;
    info.mergeCells("A2:D2");
    info.getCell("A2").value = "Professional financial export generated from the selected tab and date range";
    info.getCell("A2").font = { italic: true, color: { argb: darkPurple } };
    info.getCell("A2").alignment = { horizontal: "center" };
    const metaRows = [
      ["Selected tab", exportTabTitles[activeTab]],
      ["Report period", exportDateLabel],
      ["Generated at", new Date().toLocaleString("en-GB")],
      ["Rows exported", exportRowsByTab[activeTab].length],
    ];
    metaRows.forEach((values, index) => {
      const row = info.addRow(values);
      row.height = 22;
      row.getCell(1).font = { bold: true, color: { argb: darkPurple } };
      row.getCell(2).font = { color: { argb: darkPurple } };
      if (index % 2 === 0) row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: cream } };
    });
    info.addRow([]);
    const summaryHeader = info.addRow(["Key result", "Value"]);
    styleHeader(summaryHeader);
    exportRowsByTab[activeTab].slice(0, 12).forEach((item) => {
      const firstKey = Object.keys(item)[0];
      const secondKey = Object.keys(item)[1];
      const row = info.addRow([firstKey, item[secondKey] ?? ""]);
      styleBody(row, row.number);
      row.getCell(1).font = { bold: true, color: { argb: darkPurple } };
    });
    info.views = [{ showGridLines: false, state: "frozen", ySplit: 7 }];
    info.autoFilter = { from: "A7", to: `B${info.rowCount}` };
    info.pageSetup = { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    info.headerFooter.oddFooter = "DeRoma Admin | &P of &N";

    const detailRows = exportRowsByTab[activeTab];
    const details = workbook.addWorksheet(exportTabTitles[activeTab].slice(0, 31), { views: [{ showGridLines: false }] });
    const detailColumns = detailRows.length ? Object.keys(detailRows[0]) : ["Message"];
    details.columns = detailColumns.map((key) => ({
      header: key,
      key,
      width: Math.min(34, Math.max(14, key.length + 4)),
    }));
    const detailHeader = details.getRow(1);
    styleHeader(detailHeader);
    detailRows.forEach((item) => {
      const row = details.addRow(detailColumns.map((key) => item[key] ?? ""));
      styleBody(row, row.number);
    });
    if (detailRows.length) {
      details.addTable({
        name: `DeRoma${activeTab}Table`,
        ref: `A1:${String.fromCharCode(64 + Math.min(detailColumns.length, 26))}${detailRows.length + 1}`,
        headerRow: true,
        totalsRow: false,
        style: { theme: "TableStyleMedium4", showRowStripes: true },
        columns: detailColumns.map((key) => ({ name: key })),
        rows: detailRows.map((item) => detailColumns.map((key) => item[key] ?? "")),
      });
    }
    details.views = [{ showGridLines: false, state: "frozen", ySplit: 1 }];
    details.autoFilter = { from: "A1", to: `${String.fromCharCode(64 + Math.min(detailColumns.length, 26))}${details.rowCount}` };
    details.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
    details.headerFooter.oddHeader = `&BDeRoma Admin | ${exportTabTitles[activeTab]}`;
    details.headerFooter.oddFooter = "&P of &N";
    details.eachRow((row) => row.eachCell((cell) => { if (typeof cell.value === "number") cell.numFmt = moneyFormat; }));

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `deroma-${activeTab}-${exportFileDate}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  };

  */

  const handleExportPdf = () => {
    const reportWindow = window.open("", "_blank", "width=1200,height=900");
    if (!reportWindow) {
      toast.warning(isRtl ? "يرجى السماح بالنوافذ المنبثقة لتصدير التقرير." : "Please allow pop-ups to export the report.");
      return;
    }

    const escapeHtml = (value: unknown) => String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;");

    const formatMoney = (val: number, rtl: boolean) => {
      const num = Math.round(Number(val || 0));
      const formatted = Math.abs(num).toLocaleString("en-US");
      if (rtl) {
        return num < 0 ? `-${formatted} ج.م` : `${formatted} ج.م`;
      }
      return num < 0 ? `-EGP ${formatted}` : `EGP ${formatted}`;
    };

    const pdfTabTitles: Record<FinancialTab, string> = {
      overview: isRtl ? "نظرة عامة والأرصدة" : exportTabTitles.overview,
      pnl: isRtl ? "قائمة الأرباح والخسائر" : exportTabTitles.pnl,
      expenses: isRtl ? "المصروفات والإيرادات" : exportTabTitles.expenses,
      orders: isRtl ? "ربحية الطلبات" : exportTabTitles.orders,
      forecasting: isRtl ? "التوقعات وإعادة التوريد" : exportTabTitles.forecasting,
    };

    const reportTitle = pdfTabTitles[activeTab];
    const rows = getExportRowsByTab(activeTab, isRtl);
    const tableColumns = rows.length ? Object.keys(rows[0]) : [isRtl ? "رسالة" : "Message"];

    const formatPdfCell = (value: unknown) => {
      if (typeof value === "number") {
        return Math.round(value).toLocaleString("en-US");
      }
      return value ?? "";
    };

    const tableRows = rows.length
      ? rows.map((row) => {
          return `<tr>${tableColumns.map((column) => {
            const val = row[column];
            const isNum = typeof val === "number";
            const formatted = formatPdfCell(val);
            let cellClass = isNum ? "amount" : "";
            if (val === "إيراد" || val === "Income") cellClass += " income";
            else if (val === "مصروف" || val === "Expense") cellClass += " expense";
            return `<td class="${cellClass.trim()}">${escapeHtml(formatted)}</td>`;
          }).join("")}</tr>`;
        }).join("")
      : `<tr><td colspan="${tableColumns.length}">${isRtl ? "لا توجد بيانات مسجلة في هذه الفترة." : "No data recorded in this period."}</td></tr>`;

    const headers = tableColumns.map((column) => `<th>${escapeHtml(column)}</th>`).join("");
    const reportPeriodLabel = isRtl ? "الفترة" : "Report Period";
    const generatedLabel = isRtl ? "تاريخ الإنشاء" : "Generated";
    const detailsHeading = isRtl ? `تفاصيل ${reportTitle}` : `${reportTitle} Details`;
    const totalSalesLabel = isRtl ? "إجمالي المبيعات" : "Total Sales";
    const expensesLabel = isRtl ? "المصروفات التشغيلية" : "Operating Expenses";
    const netProfitLabel = isRtl ? "صافي الربح" : "Net Profit";
    const rowsLabel = isRtl ? "عدد السجلات" : "Total Entries";

    const pdfPeriodLabel = activeDateFilter.preset === "all"
      ? (isRtl ? "كافة السجلات المسجلة" : "All Recorded History")
      : (isRtl
          ? `${activeDateFilter.startDate || "..."} إلى ${activeDateFilter.endDate || "..."}`
          : `${activeDateFilter.startDate || "..."} - ${activeDateFilter.endDate || "..."}`);

    const generatedDateStr = new Date().toLocaleString(isRtl ? "ar-EG" : "en-GB", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });

    reportWindow.document.write(`<!doctype html><html lang="${isRtl ? "ar" : "en"}"><head><meta charset="utf-8"><title>DeRoma ${isRtl ? "تقرير" : "Report"} - ${escapeHtml(reportTitle)}</title><style>
      *{box-sizing:border-box}
      body{
        font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
        color:#45366f;
        margin:32px;
        background:#fffaf0;
        direction:${isRtl ? "rtl" : "ltr"};
      }
      h1{color:#7565b5;margin:0 0 6px;font-size:22px}
      h2{color:#7565b5;margin:28px 0 10px;font-size:16px}
      .brand{display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #d8b46a;padding-bottom:14px}
      .brandmark{font-size:22px;font-weight:800;color:#7565b5}
      .brandmark span{font-size:13px;font-weight:700;color:#d8b46a;margin-inline-start:6px}
      .report-tag{font-size:13px;font-weight:bold;color:#7565b5}
      .meta{color:#66568f;margin:18px 0 24px;font-size:12px;line-height:1.6}
      .summary{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
      .card{border:1px solid #d8b46a;border-radius:12px;padding:12px;background:#fffdf5}
      .card span{display:block;color:#66568f;font-size:11px;margin-bottom:6px;font-weight:600}
      .card strong{font-size:17px;color:#7565b5;font-weight:800}
      table{width:100%;border-collapse:collapse;font-size:11px;background:#fffdf5;margin-top:8px}
      th{background:#8b79c6;color:#fffdf5;text-align:${isRtl ? "right" : "left"};padding:10px 8px;font-weight:bold}
      td{border-bottom:1px solid #e5ddf4;padding:9px 8px;color:#4b3b76;text-align:${isRtl ? "right" : "left"}}
      .amount{font-weight:bold;text-align:${isRtl ? "left" : "right"}}
      .income{color:#087443;font-weight:bold}
      .expense{color:#a3263a;font-weight:bold}
      @media print{
        body{margin:10mm;background:#fffaf0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        .summary{grid-template-columns:repeat(4,1fr)}
      }
    </style></head><body>
      <div class="brand">
        <div class="brandmark">DeRoma <span>${isRtl ? "لوحة الإدارة" : "ADMIN"}</span></div>
        <div class="report-tag">${escapeHtml(reportTitle)}</div>
      </div>
      <h1>${escapeHtml(reportTitle)}</h1>
      <div class="meta">
        ${reportPeriodLabel}: ${escapeHtml(pdfPeriodLabel)}<br>
        ${generatedLabel}: ${escapeHtml(generatedDateStr)}
      </div>
      <div class="summary">
        <div class="card"><span>${totalSalesLabel}</span><strong>${formatMoney(summary.totalSales, isRtl)}</strong></div>
        <div class="card"><span>${expensesLabel}</span><strong>${formatMoney(summary.totalExpenses, isRtl)}</strong></div>
        <div class="card"><span>${netProfitLabel}</span><strong>${formatMoney(summary.netProfit, isRtl)}</strong></div>
        <div class="card"><span>${rowsLabel}</span><strong>${rows.length}</strong></div>
      </div>
      <h2>${escapeHtml(detailsHeading)}</h2>
      <table>
        <thead><tr>${headers}</tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
      <script>window.onload=function(){window.focus();window.print();}</script>
    </body></html>`);
    reportWindow.document.close();
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} data-financials-dashboard className="space-y-5 text-start">
      {/* Top Title & Global Date Picker Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-[#D8B46A]/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-[#942E3A]">
              {isRtl ? "الإدارة المالية والخزينة" : "Treasury & Financial Intelligence"}
            </span>
          </div>
          <h1 className="mt-1 font-playfair text-2xl sm:text-3xl font-black text-[#942E3A]">
            {t("financials.title")}
          </h1>
          <p className="mt-0.5 text-xs text-[#6B1F2A]/70">
            {t("financials.subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#8B79C6]/60 bg-white px-3 py-2 text-xs font-bold text-[#66568F] shadow-sm transition hover:bg-[#F4F0FF]"
            title={isRtl ? "تصدير تقرير PDF للفترة المحددة" : "Export PDF report for selected period"}
          >
            <FileText className="h-4 w-4" />
            <span>{isRtl ? "تصدير PDF" : "Export PDF"}</span>
          </button>
          <button
            type="button"
            className="hidden"
            title={isRtl ? "تصدير ملف Excel للفترة المحددة" : "Export Excel workbook for selected period"}
          >
            <span>{isRtl ? "تصدير Excel" : "Export Excel"}</span>
          </button>
          <AdminDailyLogDatePicker
            currentPreset={activeDateFilter.preset}
            currentStartDate={activeDateFilter.startDate}
            currentEndDate={activeDateFilter.endDate}
            onChange={(preset, startDate, endDate) => {
              setTabDateFilters((previous) => ({
                ...previous,
                [activeTab]: { preset, startDate, endDate },
              }));
            }}
          />
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="financial-tabs flex items-center gap-1.5 overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab("overview")}
          data-active={activeTab === "overview"}
          className="admin-tab flex shrink-0 items-center gap-2 px-3.5 py-2 text-xs font-bold"
        >
          <PiggyBank className="h-4 w-4 text-[#D8B46A]" />
          <span>{isRtl ? "نظرة عامة والأرصدة" : "Overview & Safes"}</span>
        </button>

        {/* Profit & Loss tab temporarily hidden; remove the false guard to restore it. */}
        {false && (<button
          onClick={() => setActiveTab("pnl")}
          data-active={activeTab === "pnl"}
          className="admin-tab flex shrink-0 items-center gap-2 px-3.5 py-2 text-xs font-bold"
        >
          <BarChart3 className="h-4 w-4 text-[#D8B46A]" />
          <span>{isRtl ? "قائمة الأرباح والخسائر" : "Profit & Loss (P&L)"}</span>
        </button>)}

        <button
          onClick={() => setActiveTab("expenses")}
          data-active={activeTab === "expenses"}
          className="admin-tab flex shrink-0 items-center gap-2 px-3.5 py-2 text-xs font-bold"
        >
          <Receipt className="h-4 w-4 text-[#D8B46A]" />
          <span>{isRtl ? "المصروفات" : "Expenses"}</span>
          {ledgerTransactions.length > 0 && (
            <span className="rounded-full bg-[#D8B46A] px-1.5 py-0.2 text-[9px] font-black text-[#942E3A]">
              {ledgerTransactions.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("orders")}
          data-active={activeTab === "orders"}
          className="admin-tab flex shrink-0 items-center gap-2 px-3.5 py-2 text-xs font-bold"
        >
          <ShoppingBag className="h-4 w-4 text-[#D8B46A]" />
          <span>{isRtl ? "ربحية الطلبات" : "Order Profitability"}</span>
        </button>

        {/* Projections & Restock tab temporarily hidden; remove the false guard to restore it. */}
        {false && (<button
          onClick={() => setActiveTab("forecasting")}
          data-active={activeTab === "forecasting"}
          className="admin-tab flex shrink-0 items-center gap-2 px-3.5 py-2 text-xs font-bold"
        >
          <Calculator className="h-4 w-4 text-[#D8B46A]" />
          <span>{isRtl ? "التوقعات وإعادة التخزين" : "Projections & Restock"}</span>
        </button>)}
      </div>

      {/* TAB 1: OVERVIEW & SAFES */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          {/* Header + Quick Transfer */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-playfair text-lg sm:text-xl font-black text-[#942E3A]">
                {isRtl ? "الملخص التنفيذي والخزينة" : "Executive Overview & Treasury"}
              </h2>
              <p className="text-xs text-[#6B1F2A]/65">
                {isRtl ? "نظرة شاملة على السيولة، المبيعات، المخزون، وقائمة الدخل." : "Complete snapshot of liquidity, sales, inventory, and income statement."}
              </p>
            </div>
            <button
              onClick={() => setIsTransferOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-[#942E3A]/20 bg-white px-4 py-2 text-xs font-bold text-[#942E3A] hover:bg-[#FFF9EB] hover:border-[#942E3A]/40 transition shadow-xs cursor-pointer"
            >
              <ArrowRightLeft className="h-3.5 w-3.5 text-[#D8B46A]" />
              <span>{isRtl ? "تحويل بين الحسابات" : "Transfer Between Accounts"}</span>
            </button>
          </div>

          {/* Tier 1: 4 Primary KPI Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            {/* 1. Liquidity / Safe */}
            <div className="rounded-2xl bg-gradient-to-br from-[#7B6BB8] to-[#5D4E96] p-4 text-white shadow-md flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wide opacity-90">
                  {isRtl ? "رصيد الخزينة المتاح" : "Available Treasury"}
                </span>
                <div className="rounded-xl bg-white/15 p-2 text-[#D8B46A]">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-playfair text-2xl sm:text-3xl font-black text-[#D8B46A] tabular-nums">
                {formatCurrency(paymentAccounts.totalLiquidity)}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-white/15 pt-2.5 text-center text-[10px]">
                <div className="rounded-lg bg-white/10 px-1.5 py-1.5">
                  <span className="block opacity-75 text-[9px]">{isRtl ? "كاش" : "Cash"}</span>
                  <strong className="font-bold tabular-nums">{formatCurrency(paymentAccounts.cashOnHand)}</strong>
                </div>
                <div className="rounded-lg bg-white/10 px-1.5 py-1.5">
                  <span className="block opacity-75 text-[9px]">{isRtl ? "إنستا باي" : "InstaPay"}</span>
                  <strong className="font-bold tabular-nums">{formatCurrency(paymentAccounts.instapayVisa)}</strong>
                </div>
                <div className="rounded-lg bg-white/10 px-1.5 py-1.5">
                  <span className="block opacity-75 text-[9px]">{isRtl ? "محافظ" : "Wallet"}</span>
                  <strong className="font-bold tabular-nums">{formatCurrency(paymentAccounts.wallet)}</strong>
                </div>
              </div>
            </div>

            {/* 2. Net Sales */}
            <div className="rounded-2xl border border-[#942E3A]/15 bg-white p-4 shadow-xs flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 left-0 h-1 bg-[#942E3A]" />
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-bold text-[#6B1F2A]/75">
                  {isRtl ? "صافي المبيعات" : "Net Sales"}
                </span>
                <div className="rounded-xl bg-[#FFF9EB] p-2 text-[#942E3A]">
                  <ShoppingBag className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-playfair text-2xl sm:text-3xl font-black text-[#942E3A] tabular-nums">
                {formatCurrency(accountingEquations.netSales)}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-[#942E3A]/10 pt-2.5 text-[10px] text-[#6B1F2A]/70">
                <span>
                  {isRtl ? `${summary.deliveredOrdersCount} طلب مسلّم` : `${summary.deliveredOrdersCount} delivered`}
                </span>
                <span className="rounded-full bg-[#FFF9EB] px-2 py-0.5 font-bold text-[#942E3A] tabular-nums">
                  {isRtl ? `المتوسط ${formatCurrency(summary.avgOrderValue)}` : `AOV ${formatCurrency(summary.avgOrderValue)}`}
                </span>
              </div>
            </div>

            {/* 3. Gross Profit */}
            <div className="rounded-2xl border border-[#D8B46A]/45 bg-[#FFFDF5] p-4 shadow-xs flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 left-0 h-1 bg-[#D8B46A]" />
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-bold text-[#6B1F2A]/75">
                  {isRtl ? "مجمل الربح" : "Gross Profit"}
                </span>
                <div className="rounded-xl bg-[#D8B46A]/20 p-2 text-[#942E3A]">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className={`mt-2 font-playfair text-2xl sm:text-3xl font-black tabular-nums ${summary.grossProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                {formatCurrency(summary.grossProfit)}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-[#D8B46A]/25 pt-2.5 text-[10px] text-[#6B1F2A]/70">
                <span>
                  {isRtl ? `تكلفة المبيعات ${formatCurrency(summary.totalCOGS)}` : `COGS ${formatCurrency(summary.totalCOGS)}`}
                </span>
                <span className="rounded-full bg-emerald-100/80 px-2 py-0.5 font-extrabold text-emerald-800 tabular-nums">
                  {summary.grossMarginPct}%
                </span>
              </div>
            </div>

            {/* 4. Net Profit */}
            <div className="rounded-2xl border border-[#942E3A]/15 bg-white p-4 shadow-xs flex flex-col justify-between relative overflow-hidden">
              <div className={`absolute top-0 right-0 left-0 h-1 ${summary.netProfit >= 0 ? "bg-emerald-600" : "bg-rose-600"}`} />
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-bold text-[#6B1F2A]/75">
                  {isRtl ? "صافي الربح النهائي" : "Net Profit"}
                </span>
                <div className={`rounded-xl p-2 ${summary.netProfit >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                  <DollarSign className="h-4 w-4" />
                </div>
              </div>
              <p className={`mt-2 font-playfair text-2xl sm:text-3xl font-black tabular-nums ${summary.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                {formatCurrency(summary.netProfit)}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-[#942E3A]/10 pt-2.5 text-[10px] text-[#6B1F2A]/70">
                <span>
                  {isRtl ? `المصروفات ${formatCurrency(accountingEquations.totalOpEx)}` : `Expenses ${formatCurrency(accountingEquations.totalOpEx)}`}
                </span>
                <span className={`rounded-full px-2 py-0.5 font-extrabold tabular-nums ${summary.netProfit >= 0 ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
                  {summary.profitMargin}%
                </span>
              </div>
            </div>
          </div>

          {/* Tier 2: Main 2-Column Executive Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
            {/* Column 1 (7 cols): Step-by-Step Accounting Income Statement */}
            <div className="lg:col-span-7 rounded-2xl border border-[#942E3A]/15 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#942E3A]/10 bg-[#FFF9EB]/70 px-4 py-3.5 sm:px-5">
                <div className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-[#D8B46A]" />
                  <h3 className="font-playfair text-sm sm:text-base font-extrabold text-[#942E3A]">
                    {isRtl ? "قائمة الدخل والمعادلات المحاسبية" : "Income Statement & Accounting Equations"}
                  </h3>
                </div>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#942E3A] border border-[#D8B46A]/40">
                  {isRtl ? "5 معادلات أساسية" : "5 Core Equations"}
                </span>
              </div>

              <div className="divide-y divide-[#942E3A]/10 text-xs">
                {/* 1. Net Sales */}
                <div className="p-4 sm:px-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#942E3A] text-[10px] font-black text-white">1</span>
                      <span className="font-extrabold text-[#942E3A] text-[13px]">{isRtl ? "صافي المبيعات" : "Net Sales"}</span>
                    </div>
                    <strong className="font-playfair text-sm font-black text-[#942E3A] tabular-nums">{formatCurrency(accountingEquations.netSales)}</strong>
                  </div>
                  <div className="space-y-1 text-[11px] ps-7">
                    <div className="flex justify-between text-[#6B1F2A]/80">
                      <span>{isRtl ? "المبيعات (شامل المرتجع والملغي)" : "Gross Sales (incl. returns/cancelled)"}</span>
                      <span className="font-semibold tabular-nums">{formatCurrency(accountingEquations.grossSalesWithReturns)}</span>
                    </div>
                    <div className="flex justify-between text-rose-700">
                      <span>{isRtl ? "(-) مردودات المبيعات (المرتجع أو الملغي)" : "(-) Returns & Cancelled"}</span>
                      <span className="font-semibold tabular-nums">-{formatCurrency(accountingEquations.salesReturns)}</span>
                    </div>
                    <div className="flex justify-between text-rose-700">
                      <span>{isRtl ? "(-) الخصم المسموح به للعميل" : "(-) Allowed Discounts"}</span>
                      <span className="font-semibold tabular-nums">-{formatCurrency(accountingEquations.allowedDiscount)}</span>
                    </div>
                  </div>
                </div>

                {/* 2. Net Purchases */}
                <div className="p-4 sm:px-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#942E3A] text-[10px] font-black text-white">2</span>
                      <span className="font-extrabold text-[#942E3A] text-[13px]">{isRtl ? "صافي المشتريات" : "Net Purchases"}</span>
                    </div>
                    <strong className="font-playfair text-sm font-black text-[#942E3A] tabular-nums">{formatCurrency(accountingEquations.netPurchases)}</strong>
                  </div>
                  <div className="space-y-1 text-[11px] ps-7">
                    <div className="flex justify-between text-[#6B1F2A]/80">
                      <span>{isRtl ? "المشتريات (فواتير التوريد)" : "Purchases (Invoices)"}</span>
                      <span className="font-semibold tabular-nums">{formatCurrency(accountingEquations.purchasesBase)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700">
                      <span>{isRtl ? "(+) مصروفات المشتريات (الشحن)" : "(+) Purchase Shipping"}</span>
                      <span className="font-semibold tabular-nums">+{formatCurrency(accountingEquations.purchasesShipping)}</span>
                    </div>
                    <div className="flex justify-between text-rose-700">
                      <span>{isRtl ? "(-) مرتجع الفواتير" : "(-) Purchase Returns"}</span>
                      <span className="font-semibold tabular-nums">-{formatCurrency(accountingEquations.purchaseReturns)}</span>
                    </div>
                  </div>
                </div>

                {/* 3. COGS */}
                <div className="p-4 sm:px-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#942E3A] text-[10px] font-black text-white">3</span>
                      <span className="font-extrabold text-[#942E3A] text-[13px]">{isRtl ? "تكلفة المبيعات (الفعلية)" : "Cost of Sales (Actual COGS)"}</span>
                    </div>
                    <strong className="font-playfair text-sm font-black text-[#942E3A] tabular-nums">{formatCurrency(summary.totalCOGS)}</strong>
                  </div>
                </div>

                {/* 4. Gross Profit */}
                <div className="flex items-center justify-between bg-[#FFF9EB]/60 p-4 sm:px-5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#D8B46A] text-[10px] font-black text-[#942E3A]">4</span>
                    <div>
                      <span className="font-extrabold text-[#942E3A] text-[13px] block">{isRtl ? "مجمل الربح" : "Gross Profit"}</span>
                      <span className="text-[10px] text-[#6B1F2A]/65">{isRtl ? "صافي المبيعات − تكلفة المبيعات الفعلية" : "Net Sales − Actual COGS"}</span>
                    </div>
                  </div>
                  <strong className={`font-playfair text-base font-black tabular-nums ${summary.grossProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                    {formatCurrency(summary.grossProfit)}
                  </strong>
                </div>

                {/* 5. Net Profit */}
                <div className="flex items-center justify-between bg-gradient-to-l from-[#FFF9EB] to-[#FFFDF5] p-4 sm:px-5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 text-[10px] font-black text-white">5</span>
                    <div>
                      <span className="text-[#942E3A] text-sm font-black block">{isRtl ? "صافي الربح النهائي" : "Net Profit"}</span>
                      <span className="text-[10px] text-[#6B1F2A]/70">
                        {isRtl
                          ? `مجمل الربح − إجمالي المصروفات (${formatCurrency(accountingEquations.totalOpEx)})`
                          : `Gross Profit − Operating Expenses (${formatCurrency(accountingEquations.totalOpEx)})`}
                      </span>
                    </div>
                  </div>
                  <strong className={`font-playfair text-lg font-black tabular-nums ${summary.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                    {formatCurrency(summary.netProfit)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Column 2 (5 cols): Inventory Valuation + Order Averages + Expense Breakdown */}
            <div className="lg:col-span-5 space-y-4">
              {/* Inventory Valuation Card */}
              <div className="rounded-2xl border border-[#942E3A]/15 bg-white p-4 sm:p-5 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between border-b border-[#942E3A]/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Package className="h-4 w-4 text-[#D8B46A]" />
                    <h3 className="font-playfair text-sm font-extrabold text-[#942E3A]">
                      {isRtl ? "تقييم المخزون الحالي" : "Current Inventory Valuation"}
                    </h3>
                  </div>
                  <span className="rounded-full bg-[#FFF9EB] px-2.5 py-0.5 text-[10px] font-bold text-[#942E3A] border border-[#D8B46A]/35 tabular-nums">
                    {formatNumber(inventoryStats.totalItemsInStock)} {isRtl ? "قطعة" : "units"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl bg-[#FFF9EB]/55 p-3 border border-[#942E3A]/10">
                    <span className="text-[10px] font-bold text-[#6B1F2A]/65 block">{isRtl ? "تكلفة الشراء (الجملة)" : "Wholesale Cost"}</span>
                    <strong className="mt-1 block font-playfair text-base font-black text-[#942E3A] tabular-nums">
                      {formatCurrency(inventoryStats.stockWholesaleValue)}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-[#FFF9EB]/55 p-3 border border-[#942E3A]/10">
                    <span className="text-[10px] font-bold text-[#6B1F2A]/65 block">{isRtl ? "قيمة البيع المتوقعة" : "Retail Value"}</span>
                    <strong className="mt-1 block font-playfair text-base font-black text-[#942E3A] tabular-nums">
                      {formatCurrency(inventoryStats.stockRetailValue)}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-emerald-900">{isRtl ? "الربح المتوقع من بيع المخزون" : "Projected Profit on Stock"}</span>
                  <strong className="font-playfair text-base font-black text-emerald-700 tabular-nums">
                    +{formatCurrency(inventoryStats.projectedProfit)}
                  </strong>
                </div>
              </div>

              {/* Order Performance Metrics */}
              <div className="rounded-2xl border border-[#942E3A]/15 bg-white p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2 border-b border-[#942E3A]/10 pb-2.5">
                  <BarChart3 className="h-4 w-4 text-[#D8B46A]" />
                  <h3 className="font-playfair text-sm font-extrabold text-[#942E3A]">
                    {isRtl ? "مؤشرات أداء الطلبات" : "Order Performance Metrics"}
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-xl border border-[#942E3A]/10 p-3">
                    <span className="text-[10px] font-bold text-[#6B1F2A]/60 block">{isRtl ? "متوسط قيمة الطلب" : "Avg Order Value"}</span>
                    <strong className="mt-1 block font-playfair text-base font-black text-[#942E3A] tabular-nums">
                      {formatCurrency(summary.avgOrderValue)}
                    </strong>
                  </div>
                  <div className="rounded-xl border border-[#942E3A]/10 p-3">
                    <span className="text-[10px] font-bold text-[#6B1F2A]/60 block">{isRtl ? "متوسط ربح الطلب" : "Avg Profit / Order"}</span>
                    <strong className="mt-1 block font-playfair text-base font-black text-emerald-700 tabular-nums">
                      {formatCurrency(summary.avgProfitPerOrder)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Operating Expenses Breakdown */}
              <div className="rounded-2xl border border-[#942E3A]/15 bg-white p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-[#942E3A]/10 pb-2.5">
                  <div className="flex items-center gap-2">
                    <PieChart className="h-4 w-4 text-[#D8B46A]" />
                    <h3 className="font-playfair text-sm font-extrabold text-[#942E3A]">
                      {isRtl ? "توزيع المصروفات التشغيلية" : "Operating Expenses Breakdown"}
                    </h3>
                  </div>
                  <strong className="text-xs font-black text-rose-700 tabular-nums">
                    {formatCurrency(accountingEquations.totalOpEx)}
                  </strong>
                </div>

                {Object.keys(expensesByCategory).length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#6B1F2A]/50">
                    {isRtl ? "لا توجد مصروفات تشغيلية في الفترة المحددة." : "No operating expenses in this period."}
                  </p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {Object.entries(expensesByCategory)
                      .sort(([, a], [, b]) => b - a)
                      .map(([catKey, catAmt]) => {
                        const pct = accountingEquations.totalOpEx > 0 ? Math.round((catAmt / accountingEquations.totalOpEx) * 100) : 0;
                        return (
                          <div key={catKey} className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-[#6B1F2A]">{getCategoryLabel(catKey, isRtl)}</span>
                              <span className="font-bold text-[#942E3A] tabular-nums">
                                {formatCurrency(catAmt)} <span className="text-[10px] text-[#6B1F2A]/55">({pct}%)</span>
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#FFF9EB]">
                              <div
                                className="h-full rounded-full bg-gradient-to-l from-[#942E3A] to-[#D8B46A]"
                                style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Transfers History Log */}
          {transfers.length > 0 && (
            <div className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 shadow-xs">
              <h3 className="font-playfair text-sm font-bold text-[#942E3A] mb-3">
                {isRtl ? "سجل التحويلات بين الحسابات" : "Recent Account Transfers Log"}
              </h3>
              <div className="space-y-2 text-xs">
                {transfers.slice(0, 5).map((tr) => (
                  <div key={tr.id} className="flex items-center justify-between rounded-xl bg-[#FFF9EB]/60 p-2.5">
                    <div>
                      <span className="font-bold text-[#942E3A]">
                        {getAccountLabel(tr.fromAccount, isRtl)} → {getAccountLabel(tr.toAccount, isRtl)}
                      </span>
                      {tr.notes && <span className="block text-[10px] text-[#6B1F2A]/60">{tr.notes}</span>}
                    </div>
                    <div className="text-end">
                      <strong className="text-[#942E3A] font-black tabular-nums">{formatCurrency(tr.amount)}</strong>
                      <span className="block text-[9px] text-[#6B1F2A]/50">
                        {new Date(tr.date).toLocaleDateString(isRtl ? "ar-EG" : "en-US", { month: "short", day: "numeric" })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PROFIT & LOSS STATEMENT (P&L) */}
      {activeTab === "pnl" && (
        <div className="space-y-4">
          <div>
            <h2 className="font-playfair text-lg font-bold text-[#942E3A]">{isRtl ? "قائمة الدخل (الربح والخسارة)" : "Income Statement (Profit & Loss)"}</h2>
            <p className="text-xs text-[#6B1F2A]/70">{isRtl ? "تفصيل مالي لإيرادات المتجر وتكاليفه ومصروفاته التشغيلية وصافي الربح." : "Official financial breakdown of store revenues, costs, operating expenses, and net profit."}</p>
          </div>

          <div className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 sm:p-6 shadow-xs">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[#942E3A]/15 text-[10px] uppercase text-[#6B1F2A]/60">
                  <th className="pb-3 text-start">{isRtl ? "البند المالي" : "Financial Line Item"}</th>
                  <th className="pb-3 text-end">{isRtl ? "المبلغ (ج.م)" : "Amount (EGP)"}</th>
                  <th className="pb-3 text-end">{isRtl ? "% من إجمالي المبيعات" : "% of Gross Sales"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#942E3A]/10">
                {/* Gross Revenue */}
                <tr className="bg-[#FFF9EB]/30">
                  <td className="py-3 text-start font-bold text-[#942E3A]">{isRtl ? "1. إجمالي إيرادات المبيعات" : "1. Gross Sales Revenue"}</td>
                  <td className="py-3 text-end font-bold text-[#942E3A]">{formatCurrency(grossSalesBeforeDiscounts)}</td>
                  <td className="py-3 text-end font-bold text-[#942E3A]">100%</td>
                </tr>

                {/* Promotional Discounts */}
                <tr>
                  <td className="py-2.5 px-4 text-start text-[#6B1F2A]">{isRtl ? "مطروحًا: الخصومات الترويجية" : "Less: Promotional Discounts"}</td>
                  <td className="py-2.5 text-end text-red-600">({formatCurrency(summary.totalDiscounts)})</td>
                  <td className="py-2.5 text-end text-[#6B1F2A]/70">
                    {grossSalesBeforeDiscounts > 0 ? ((summary.totalDiscounts / grossSalesBeforeDiscounts) * 100).toFixed(1) : 0}%
                  </td>
                </tr>

                {/* Net Sales */}
                <tr className="font-semibold text-[#942E3A]">
                  <td className="py-2.5 text-start">{isRtl ? "2. صافي إيرادات المبيعات" : "2. Net Sales Revenue"}</td>
                  <td className="py-2.5 text-end">{formatCurrency(summary.totalSales)}</td>
                  <td className="py-2.5 text-end">
                    {grossSalesBeforeDiscounts > 0 ? ((summary.totalSales / grossSalesBeforeDiscounts) * 100).toFixed(1) : 0}%
                  </td>
                </tr>

                {/* Cost of Goods Sold */}
                <tr>
                  <td className="py-2.5 px-4 text-start text-[#6B1F2A]">{isRtl ? "يُخصم: تكلفة البضاعة المباعة" : "Less: Cash Product Cost (COGS)"}</td>
                  <td className="py-2.5 text-end text-red-600">({formatCurrency(summary.totalCOGS)})</td>
                  <td className="py-2.5 text-end text-[#6B1F2A]/70">
                    {summary.totalSales > 0 ? ((summary.totalCOGS / summary.totalSales) * 100).toFixed(1) : 0}%
                  </td>
                </tr>

                {/* Gross Profit */}
                <tr className="bg-[#FFF9EB] font-bold text-[#942E3A]">
                  <td className="py-3 text-start">{isRtl ? "3. إجمالي أرباح التشغيل" : "3. Gross Operating Profit"}</td>
                  <td className="py-3 text-end font-black">{formatCurrency(summary.grossProfit)}</td>
                  <td className="py-3 text-end font-black">{summary.grossMarginPct}%</td>
                </tr>

                {/* Operating Expenses Section */}
                <tr className="bg-[#f7f1e8]/40">
                  <td colSpan={3} className="py-2 text-start font-bold text-[11px] text-[#942E3A] uppercase tracking-wider">
                    {isRtl ? "4. تفاصيل المصروفات التشغيلية" : "4. Operating Expenses Breakdown"}
                  </td>
                </tr>

                {Object.entries(expensesByCategory).map(([catKey, catAmt]) => (
                  <tr key={catKey}>
                    <td className="py-2 px-6 text-start text-[#6B1F2A]/80">{CATEGORY_LABELS[catKey] || catKey}</td>
                    <td className="py-2 text-end text-red-600">({formatCurrency(catAmt)})</td>
                    <td className="py-2 text-end text-[#6B1F2A]/60">
                      {summary.totalSales > 0 ? ((catAmt / summary.totalSales) * 100).toFixed(1) : 0}%
                    </td>
                  </tr>
                ))}

                <tr className="font-semibold text-[#6B1F2A]">
                  <td className="py-2.5 px-4 text-start">{isRtl ? "إجمالي المصروفات التشغيلية" : "Total Operating Expenses"}</td>
                  <td className="py-2.5 text-end text-red-700">({formatCurrency(summary.totalExpenses)})</td>
                  <td className="py-2.5 text-end">
                    {summary.totalSales > 0 ? ((summary.totalExpenses / summary.totalSales) * 100).toFixed(1) : 0}%
                  </td>
                </tr>

                {/* Net Income */}
                <tr className="bg-[#942E3A] text-[#FFF9EB] font-black text-sm">
                  <td className="py-3.5 px-3 text-start rounded-s-xl">{isRtl ? "5. صافي الدخل التشغيلي (صافي الربح)" : "5. Net Operating Income (Net Profit)"}</td>
                  <td className="py-3.5 text-end font-extrabold">{formatCurrency(summary.netProfit)}</td>
                  <td className="py-3.5 text-end px-3 rounded-e-xl">{summary.profitMargin}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: EXPENSES & INCOME (FINANCIAL TRANSACTIONS) */}
      {activeTab === "expenses" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[#D8B46A]/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-[#942E3A]">
                  {isRtl ? "إدارة السيولة والمعاملات المالية" : "Treasury & Cashflow"}
                </span>
              </div>
              <h2 className="mt-1 font-playfair text-xl sm:text-2xl font-black text-[#942E3A]">
                {isRtl ? "إدارة المعاملات المالية (المصروفات والإيرادات)" : "Financial Transactions (Expenses & Income)"}
              </h2>
              <p className="text-xs text-[#6B1F2A]/70">
                {isRtl
                  ? "تسجيل ومتابعة مصروفات التشغيل والإيرادات وفواتير الشراء."
                  : "Record and track operating expenses, income, and purchase invoices."}
              </p>
            </div>
            <button
              onClick={openAddExpenseModal}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#942E3A] px-4 py-2.5 text-xs font-bold text-[#FFF9EB] hover:bg-[#7A242F] transition shadow-md self-start sm:self-auto cursor-pointer"
            >
              <PlusCircle className="h-4 w-4 text-[#D8B46A]" />
              <span>{isRtl ? "+ إضافة حركة جديدة (مصروف / إيراد)" : "+ Add New Transaction"}</span>
            </button>
          </div>

          {/* Transactions Tab KPI Summary Cards (Only metrics belonging to this tab) */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 shadow-xs">
              <span className="text-[11px] font-bold text-[#6B1F2A]/70 block truncate">
                {isRtl ? "إيرادات الطلبات" : "Orders Revenue"}
              </span>
              <strong className="font-playfair text-xl font-black text-[#942E3A] block mt-1 tabular-nums">
                {formatCurrency(summary.totalSales)}
              </strong>
              <span className="text-[10px] text-[#6B1F2A]/60 block mt-0.5">{isRtl ? "مبيعات الطلبات المسلمة" : "Delivered orders sales"}</span>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
              <span className="text-[11px] font-bold text-emerald-800 block truncate">
                {isRtl ? "إجمالي الدخل والإيرادات" : "Total Income / Inflow"}
              </span>
              <strong className="font-playfair text-xl font-black text-emerald-700 block mt-1 tabular-nums">
                +{formatCurrency(totalIncome)}
              </strong>
              <span className="text-[10px] text-emerald-600 block mt-0.5">{isRtl ? "مبيعات الطلبات + الدخل الإضافي" : "Orders + external income"}</span>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-xs">
              <span className="text-[11px] font-bold text-rose-800 block truncate">
                {isRtl ? "المصروفات التشغيلية" : "Operating Expenses"}
              </span>
              <strong className="font-playfair text-xl font-black text-rose-700 block mt-1 tabular-nums">
                -{formatCurrency(totalOperatingExpenses)}
              </strong>
              <span className="text-[10px] text-rose-600 block mt-0.5">{isRtl ? "مصاريف تشغيل المتجر" : "Excl. purchase invoices"}</span>
            </div>

            <div className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 shadow-xs">
              <span className="text-[11px] font-bold text-purple-800 block truncate">
                {isRtl ? "فواتير الشراء والتوريد" : "Purchase Invoices"}
              </span>
              <strong className="font-playfair text-xl font-black text-purple-700 block mt-1 tabular-nums">
                -{formatCurrency(totalPurchaseInvoices)}
              </strong>
              <span className="text-[10px] text-purple-600 block mt-0.5">{isRtl ? "مشتريات البضاعة من الموردين" : "Supplier stock purchases"}</span>
            </div>

            <div className="rounded-2xl border border-[#942E3A]/20 bg-[#FFF9EB]/60 p-4 shadow-xs">
              <span className="text-[11px] font-bold text-[#942E3A] block truncate">
                {isRtl ? "إجمالي الصادر" : "Total Outflow"}
              </span>
              <strong className="font-playfair text-xl font-black text-[#942E3A] block mt-1 tabular-nums">
                -{formatCurrency(totalOperatingExpenses + totalPurchaseInvoices)}
              </strong>
              <span className="text-[10px] text-[#6B1F2A]/70 block mt-0.5">
                {isRtl ? "المصروفات التشغيلية + فواتير الشراء" : "Expenses + purchase invoices"}
              </span>
            </div>
          </div>

          {/* Search, Type & Category Filter Toolbar */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between bg-white p-3 rounded-2xl border border-[#942E3A]/10 shadow-xs">
            <div className="relative flex-1">
              <Search className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#D8B46A] ${isRtl ? "right-3" : "left-3"}`} />
              <input
                type="text"
                placeholder={isRtl ? "البحث بالبيان أو الملاحظات..." : "Search title or notes..."}
                value={expenseSearch}
                onChange={(e) => setExpenseSearch(e.target.value)}
                className={`w-full rounded-xl border border-[#942E3A]/20 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A] ${isRtl ? "pr-9 pl-3 text-right" : "pl-9 pr-3 text-left"}`}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
              {/* Type Filter */}
              <div className="flex items-center gap-1 bg-[#FFF9EB] p-1 rounded-xl border border-[#D8B46A]/30 text-xs w-full sm:w-auto overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className={`flex-1 sm:flex-none whitespace-nowrap text-center px-2.5 py-1.5 sm:py-1 rounded-lg font-bold transition text-[11px] cursor-pointer ${typeFilter === "all" ? "bg-[#942E3A] text-white shadow-xs" : "text-[#6B1F2A]/70 hover:text-[#942E3A]"}`}
                >
                  {isRtl ? "الكل" : "All"}
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter("expense")}
                  className={`flex-1 sm:flex-none whitespace-nowrap text-center px-2.5 py-1.5 sm:py-1 rounded-lg font-bold transition text-[11px] cursor-pointer ${typeFilter === "expense" ? "bg-rose-700 text-white shadow-xs" : "text-[#6B1F2A]/70 hover:text-rose-700"}`}
                >
                  {isRtl ? "المصروفات" : "Expenses"}
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter("income")}
                  className={`flex-1 sm:flex-none whitespace-nowrap text-center px-2.5 py-1.5 sm:py-1 rounded-lg font-bold transition text-[11px] cursor-pointer ${typeFilter === "income" ? "bg-emerald-700 text-white shadow-xs" : "text-[#6B1F2A]/70 hover:text-emerald-700"}`}
                >
                  {isRtl ? "الإيرادات" : "Income"}
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter("purchase")}
                  className={`flex-1 sm:flex-none whitespace-nowrap text-center px-2.5 py-1.5 sm:py-1 rounded-lg font-bold transition text-[11px] cursor-pointer ${typeFilter === "purchase" ? "bg-purple-700 text-white shadow-xs" : "text-[#6B1F2A]/70 hover:text-purple-700"}`}
                >
                  {isRtl ? "فواتير البضاعة" : "Purchase Invoices"}
                </button>
              </div>

              {/* Custom Styled Category Filter Dropdown */}
              <div className={`relative w-full sm:w-auto ${isCategoryFilterDropdownOpen ? "z-50" : ""}`}>
                <button
                  type="button"
                  onClick={() => setIsCategoryFilterDropdownOpen(!isCategoryFilterDropdownOpen)}
                  className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-2 rounded-xl border border-[#942E3A]/20 bg-[#FFF9EB] px-3.5 py-2 sm:py-1.5 text-xs font-bold text-[#942E3A] hover:border-[#942E3A] transition cursor-pointer shadow-xs"
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[#D8B46A]" />
                    <span>
                      {expenseCategoryFilter === "all"
                        ? (isRtl ? "كل الفئات" : "All Categories")
                        : (isRtl
                          ? (expenseCategoryFilter === "capital" ? "رأس مال / استثمارات"
                            : expenseCategoryFilter === "external_profit" ? "أرباح خارجية"
                            : expenseCategoryFilter === "supplier_refund" ? "استرداد ومرتجعات توريد"
                            : expenseCategoryFilter === "other_income" ? "إيرادات أخرى"
                            : expenseCategoryFilter === "marketing" ? "التسويق والإعلانات"
                            : expenseCategoryFilter === "shipping_ops" ? "اللوجستيات والشحن"
                            : expenseCategoryFilter === "packaging" ? "الحقائب والتغليف"
                            : expenseCategoryFilter === "utilities" ? "الخدمات والمرافق"
                            : expenseCategoryFilter === "salaries" ? "الرواتب والعمولات"
                            : expenseCategoryFilter === "purchase_invoice" ? "فواتير الشراء والتوريد"
                            : expenseCategoryFilter === "order_sales" ? "مبيعات الطلبات"
                            : "مصروفات أخرى")
                          : expenseCategoryFilter)}
                    </span>
                  </span>
                  <ChevronDown className={`h-4 w-4 text-[#D8B46A] transition-transform ${isCategoryFilterDropdownOpen ? "rotate-180" : ""}`} />
                </button>

                {isCategoryFilterDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsCategoryFilterDropdownOpen(false)}
                    />
                    <div className={`absolute ${isRtl ? "left-0 right-auto" : "right-0 left-auto"} top-full mt-2 z-[100] w-full sm:w-64 rounded-2xl border border-[#942E3A]/15 bg-white p-2 shadow-2xl space-y-1.5 text-xs animate-in fade-in zoom-in-95 duration-150`}>
                      {/* All Option */}
                      <button
                        type="button"
                        onClick={() => {
                          setExpenseCategoryFilter("all");
                          setIsCategoryFilterDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-start font-bold transition cursor-pointer ${
                          expenseCategoryFilter === "all"
                            ? "bg-[#942E3A] text-white"
                            : "text-[#6B1F2A] hover:bg-[#FFF9EB]"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Layers className="h-4 w-4" />
                          <span>{isRtl ? "كل الفئات المتاحة" : "All Categories"}</span>
                        </div>
                        {expenseCategoryFilter === "all" && <Check className="h-4 w-4 text-[#D8B46A]" />}
                      </button>

                      <div
                        onWheel={(e) => e.stopPropagation()}
                        onTouchMove={(e) => e.stopPropagation()}
                        className="max-h-60 overflow-y-auto overscroll-contain touch-pan-y space-y-2 pr-1.5 text-xs [scrollbar-width:thin] [::-webkit-scrollbar]:w-1.5 [::-webkit-scrollbar-thumb]:bg-[#D8B46A] [::-webkit-scrollbar-thumb]:rounded-full"
                      >
                        {/* Expense Categories Group */}
                        <div>
                          <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-rose-800 bg-rose-50 rounded-lg mb-1 flex items-center gap-1">
                            <Receipt className="h-3 w-3 text-rose-600" />
                            <span>{isRtl ? "فئات المصروفات" : "Expense Categories"}</span>
                          </div>
                          <div className="space-y-0.5">
                            {[
                              { id: "marketing", ar: "التسويق والإعلانات", en: "Marketing & Ads", icon: Tag },
                              { id: "shipping_ops", ar: "اللوجستيات والشحن", en: "Shipping & Ops", icon: Package },
                              { id: "packaging", ar: "الحقائب والتغليف", en: "Packaging & Supplies", icon: ShoppingBag },
                              { id: "utilities", ar: "الخدمات والمرافق", en: "Utilities & Bills", icon: Building2 },
                              { id: "salaries", ar: "الرواتب والعمولات", en: "Salaries & Commissions", icon: Wallet },
                              { id: "purchase_invoice", ar: "فواتير الشراء والتوريد", en: "Purchase Invoices", icon: Receipt },
                              { id: "other", ar: "مصروفات أخرى", en: "Other Expenses", icon: DollarSign },
                            ].map((item) => {
                              const IconComponent = item.icon;
                              const isSelected = expenseCategoryFilter === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    setExpenseCategoryFilter(item.id);
                                    setIsCategoryFilterDropdownOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-start transition cursor-pointer ${
                                    isSelected
                                      ? "bg-[#942E3A] text-white font-bold"
                                      : "text-[#6B1F2A]/90 hover:bg-[#FFF9EB]"
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <IconComponent className={`h-3.5 w-3.5 ${isSelected ? "text-[#D8B46A]" : "text-[#942E3A]/70"}`} />
                                    <span>{isRtl ? item.ar : item.en}</span>
                                  </div>
                                  {isSelected && <Check className="h-3.5 w-3.5 text-[#D8B46A]" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Income Categories Group */}
                        <div>
                          <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-50 rounded-lg mb-1 flex items-center gap-1">
                            <ArrowUpRight className="h-3 w-3 text-emerald-600" />
                            <span>{isRtl ? "فئات الإيرادات والدخل" : "Income Categories"}</span>
                          </div>
                          <div className="space-y-0.5">
                            {[
                              { id: "order_sales", ar: "مبيعات الطلبات", en: "Order Sales", icon: ShoppingBag },
                              { id: "capital", ar: "رأس مال / استثمارات", en: "Capital / Investment", icon: PiggyBank },
                              { id: "external_profit", ar: "أرباح خارجية", en: "External Profits", icon: TrendingUp },
                              { id: "supplier_refund", ar: "استرداد ومرتجعات توريد", en: "Supplier Refunds", icon: ArrowRightLeft },
                              { id: "other_income", ar: "إيرادات أخرى", en: "Other Income", icon: Sparkles },
                            ].map((item) => {
                              const IconComponent = item.icon;
                              const isSelected = expenseCategoryFilter === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    setExpenseCategoryFilter(item.id);
                                    setIsCategoryFilterDropdownOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-start transition cursor-pointer ${
                                    isSelected
                                      ? "bg-emerald-700 text-white font-bold"
                                      : "text-emerald-950 hover:bg-emerald-50"
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <IconComponent className={`h-3.5 w-3.5 ${isSelected ? "text-emerald-200" : "text-emerald-700"}`} />
                                    <span>{isRtl ? item.ar : item.en}</span>
                                  </div>
                                  {isSelected && <Check className="h-3.5 w-3.5 text-emerald-200" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Transactions Table & Mobile List */}
          <div className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 shadow-xs">
            {filteredExpenses.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#6B1F2A]/60">
                <Receipt className="h-8 w-8 text-[#D8B46A]/60 mx-auto mb-2" />
                <span>{isRtl ? "لا توجد معاملات مالية مطابقة للفلتر الحقيقي." : "No matching transactions found."}</span>
              </div>
            ) : (
              <>
                {/* Desktop View Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-start text-xs">
                    <thead className="border-b border-[#942E3A]/10 text-[10px] uppercase text-[#6B1F2A]/60">
                      <tr>
                        <th className="pb-2.5 text-start">{isRtl ? "التاريخ" : "Date"}</th>
                        <th className="pb-2.5 text-start">{isRtl ? "نوع الحركة" : "Type"}</th>
                        <th className="pb-2.5 text-start">{isRtl ? "البيان والتفاصيل" : "Title & Details"}</th>
                        <th className="pb-2.5 text-start">{isRtl ? "الفئة" : "Category"}</th>
                        <th className="pb-2.5 text-start">{isRtl ? "الحساب المالي" : "Payment Account"}</th>
                        <th className="pb-2.5 text-end">{isRtl ? "المبلغ" : "Amount"}</th>
                        <th className="pb-2.5 text-center">{isRtl ? "الإجراءات والتحكم" : "Control"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#942E3A]/10">
                      {filteredExpenses.map((expense) => {
                        const isIncome = expense.type === "income";
                        const isPurchase = expense.category === "purchase_invoice" || expense.isPurchaseInvoice;

                        return (
                          <tr key={expense.id} className="hover:bg-[#FFF9EB]/50 transition">
                            <td className="py-3 text-start text-[#6B1F2A]/70 font-medium whitespace-nowrap">
                              {new Date(expense.date).toLocaleDateString(isRtl ? "ar-EG" : "en-GB", { month: "short", day: "numeric", year: "numeric" })}
                            </td>
                            <td className="py-3 text-start whitespace-nowrap">
                              {isIncome ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-300">
                                  <ArrowUpRight className="h-3 w-3" />
                                  {isRtl ? "إيراد / دخل" : "Income"}
                                </span>
                              ) : isPurchase ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold text-purple-800 border border-purple-300">
                                  <Package className="h-3 w-3" />
                                  {isRtl ? "فاتورة توريد" : "Purchase Invoice"}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-800 border border-rose-300">
                                  <Receipt className="h-3 w-3" />
                                  {isRtl ? "مصروف" : "Expense"}
                                </span>
                              )}
                            </td>
                            <td className="py-3 text-start font-bold text-[#942E3A]">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{expense.title}</span>
                                {isPurchase && expense.invoiceTotal !== undefined && expense.invoiceTotal > expense.amount + 0.005 && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                                      expense.amount <= 0.005
                                        ? "bg-rose-100 text-rose-700"
                                        : "bg-amber-100 text-amber-800"
                                    }`}
                                  >
                                    {expense.amount <= 0.005 ? (isRtl ? "آجل" : "Deferred") : (isRtl ? "جزئي" : "Partial")}
                                  </span>
                                )}
                              </div>
                              {expense.notes && (
                                <span className="block text-[10px] font-normal text-[#6B1F2A]/60 mt-0.5">{expense.notes}</span>
                              )}
                            </td>
                            <td className="py-3 text-start whitespace-nowrap">
                              <span className="rounded-md bg-[#FFF9EB] px-2 py-0.5 text-[10px] font-bold text-[#942E3A] border border-[#D8B46A]/30">
                                {getCategoryLabel(expense.category, isRtl)}
                              </span>
                            </td>
                            <td className="py-3 text-start text-[#6B1F2A] whitespace-nowrap">
                              {getAccountLabel(expense.paymentAccount, isRtl)}
                            </td>
                            <td className="py-3 text-end font-black whitespace-nowrap">
                              {isIncome ? (
                                <span className="text-emerald-700 font-extrabold text-sm">+{formatCurrency(expense.amount)}</span>
                              ) : (
                                <div>
                                  <span className="text-rose-700 font-extrabold text-sm">
                                    {expense.amount <= 0.005 ? formatCurrency(0) : `-${formatCurrency(expense.amount)}`}
                                  </span>
                                  {isPurchase && expense.invoiceTotal !== undefined && expense.invoiceTotal > expense.amount + 0.005 && (
                                    <span className="block text-[10px] font-semibold text-[#6B1F2A]/75 mt-0.5">
                                      {isRtl
                                        ? `من أصل ${formatCurrency(expense.invoiceTotal)} · متبقي ${formatCurrency(expense.invoiceTotal - expense.amount)}`
                                        : `of ${formatCurrency(expense.invoiceTotal)} · due ${formatCurrency(expense.invoiceTotal - expense.amount)}`}
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 text-center whitespace-nowrap">
                              {expense.isOrderIncome && expense.orderId ? (
                                <Link
                                  href={`/admin/orders/${expense.orderId}`}
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
                                >
                                  <span>{isRtl ? "عرض الطلب" : "View Order"}</span>
                                  <ArrowUpRight className="h-3 w-3" />
                                </Link>
                              ) : expense.isPurchaseInvoice ? (
                                expense.invoiceId ? (
                                  <Link
                                    href={`/admin/suppliers/invoices/${expense.invoiceId}`}
                                    className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-1 text-[10px] font-bold text-purple-700 border border-purple-200 hover:bg-purple-100 transition"
                                  >
                                    <span>{isRtl ? "عرض الفاتورة" : "View Invoice"}</span>
                                    <ArrowUpRight className="h-3 w-3" />
                                  </Link>
                                ) : (
                                  <span
                                    className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-1 text-[10px] font-bold text-stone-500 border border-stone-200"
                                    title={isRtl ? "فاتورة شراء مرتبطة بالموردين" : "Linked purchase invoice"}
                                  >
                                    <Lock className="h-3 w-3 text-stone-400" />
                                    <span>{isRtl ? "فاتورة شراء" : "Purchase"}</span>
                                  </span>
                                )
                              ) : (
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    onClick={() => openEditExpenseModal(expense)}
                                    className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                                    title={isRtl ? "تعديل الحركة" : "Edit Transaction"}
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteExpense(expense.id)}
                                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                    title={isRtl ? "حذف الحركة" : "Delete Transaction"}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile View Cards */}
                <div className="md:hidden space-y-3">
                  {filteredExpenses.map((expense) => {
                    const isIncome = expense.type === "income";
                    const isPurchase = expense.category === "purchase_invoice" || expense.isPurchaseInvoice;

                    return (
                      <div key={expense.id} className="rounded-xl border border-[#942E3A]/10 bg-[#FFF9EB]/30 p-3 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-[#6B1F2A]/60 font-medium">
                            {new Date(expense.date).toLocaleDateString("ar-EG", { day: "numeric", month: "short", year: "numeric" })}
                          </span>

                          {isIncome ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-800">
                              <ArrowUpRight className="h-3 w-3" />
                              {isRtl ? "إيراد / دخل" : "Income"}
                            </span>
                          ) : isPurchase ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[9px] font-bold text-purple-800">
                              <Package className="h-3 w-3" />
                              {isRtl ? "فاتورة توريد" : "Purchase"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-bold text-rose-800">
                              <Receipt className="h-3 w-3" />
                              {isRtl ? "مصروف" : "Expense"}
                            </span>
                          )}
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <strong className="font-bold text-[#942E3A] block text-sm">{expense.title}</strong>
                              {isPurchase && expense.invoiceTotal !== undefined && expense.invoiceTotal > expense.amount + 0.005 && (
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                    expense.amount <= 0.005 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {expense.amount <= 0.005 ? (isRtl ? "آجل" : "Deferred") : (isRtl ? "جزئي" : "Partial")}
                                </span>
                              )}
                            </div>
                            {expense.notes && <p className="text-[10px] text-[#6B1F2A]/70 mt-0.5">{expense.notes}</p>}
                          </div>
                          <div className="text-end">
                            <strong className={`font-playfair text-base font-black ${isIncome ? "text-emerald-700" : "text-rose-700"}`}>
                              {isIncome
                                ? `+${formatCurrency(expense.amount)}`
                                : expense.amount <= 0.005
                                  ? formatCurrency(0)
                                  : `-${formatCurrency(expense.amount)}`}
                            </strong>
                            {isPurchase && expense.invoiceTotal !== undefined && expense.invoiceTotal > expense.amount + 0.005 && (
                              <span className="block text-[9px] font-semibold text-[#6B1F2A]/75">
                                {isRtl
                                  ? `من ${formatCurrency(expense.invoiceTotal)} · متبقي ${formatCurrency(expense.invoiceTotal - expense.amount)}`
                                  : `of ${formatCurrency(expense.invoiceTotal)} · due ${formatCurrency(expense.invoiceTotal - expense.amount)}`}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-[#942E3A]/10 pt-2 text-[10px]">
                          <span className="rounded-md bg-white px-2 py-0.5 font-bold text-[#942E3A] border border-[#D8B46A]/30">
                            {getCategoryLabel(expense.category, isRtl)}
                          </span>

                          <div className="flex items-center gap-2">
                            <span className="text-[#6B1F2A]/60">{getAccountLabel(expense.paymentAccount, isRtl)}</span>
                            {expense.isOrderIncome && expense.orderId ? (
                              <Link
                                href={`/admin/orders/${expense.orderId}`}
                                className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 border border-emerald-200"
                              >
                                <span>{isRtl ? "الطلب" : "Order"}</span>
                                <ArrowUpRight className="h-2.5 w-2.5" />
                              </Link>
                            ) : expense.isPurchaseInvoice ? (
                              expense.invoiceId ? (
                                <Link
                                  href={`/admin/suppliers/invoices/${expense.invoiceId}`}
                                  className="inline-flex items-center gap-1 rounded bg-purple-50 px-1.5 py-0.5 text-[9px] font-bold text-purple-700 border border-purple-200"
                                >
                                  <span>{isRtl ? "الفاتورة" : "Invoice"}</span>
                                  <ArrowUpRight className="h-2.5 w-2.5" />
                                </Link>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded bg-stone-100 px-1.5 py-0.5 text-[9px] font-bold text-stone-500">
                                  <Lock className="h-2.5 w-2.5" />
                                  <span>{isRtl ? "فاتورة" : "Invoice"}</span>
                                </span>
                              )
                            ) : (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => {
                                    setEditingExpense(expense);
                                    setModalTransactionType((expense.type || "expense") as "expense" | "income");
                                    setErrorMsg(null);
                                  }}
                                  className="rounded p-1 text-blue-600 hover:bg-blue-50"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteExpense(expense.id)}
                                  className="rounded p-1 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: ORDERS PROFIT */}
      {activeTab === "orders" && (
        <div className="space-y-4">
          <div>
            <h2 className="font-playfair text-lg font-bold text-[#942E3A]">{isRtl ? "تفاصيل ربحية الطلبات" : "Order Profitability Breakdown"}</h2>
            <p className="text-xs text-[#6B1F2A]/70">
              {isRtl
                ? "صافي مبيعات الأوردر (بعد الخصم والشحن) وصافي الربح بعد طرح جملة المنتج."
                : "Order net sales (after discount & shipping) and net profit after deducting product wholesale cost."}
            </p>
          </div>

          {(() => {
            const ordersTotalSales = filteredOrders.reduce((s, o) => s + Number(o.totalPrice || 0), 0);
            const ordersTotalCost = filteredOrders.reduce((s, o) => s + Number(o.itemsCost || 0), 0);
            const ordersTotalDiscount = filteredOrders.reduce((s, o) => s + Number(o.discountAmount || 0), 0);
            const ordersTotalProfit = filteredOrders.reduce((s, o) => s + Number(o.orderProfit || 0), 0);
            const ordersMarginPct = ordersTotalSales > 0 ? Math.round((ordersTotalProfit / ordersTotalSales) * 100) : 0;
            const ordersAvgProfit = filteredOrders.length > 0 ? Math.round(ordersTotalProfit / filteredOrders.length) : 0;

            return (
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#942E3A]/15 bg-white p-4 shadow-xs">
                  <span className="text-[11px] font-bold text-[#6B1F2A]/70 block truncate">
                    {isRtl ? "إجمالي المبيعات (بعد الخصم والشحن)" : "Total Orders Net Sales"}
                  </span>
                  <strong className="font-playfair text-xl font-black text-[#942E3A] block mt-1 tabular-nums">
                    {formatCurrency(ordersTotalSales)}
                  </strong>
                  <span className="text-[10px] text-[#6B1F2A]/60 block mt-0.5">
                    {isRtl ? `${filteredOrders.length} طلب | خصومات ${formatCurrency(ordersTotalDiscount)}` : `${filteredOrders.length} orders | discounts ${formatCurrency(ordersTotalDiscount)}`}
                  </span>
                </div>

                <div className="rounded-2xl border border-[#942E3A]/15 bg-white p-4 shadow-xs">
                  <span className="text-[11px] font-bold text-[#6B1F2A]/70 block truncate">
                    {isRtl ? "إجمالي جملة المنتجات" : "Total Wholesale Cost"}
                  </span>
                  <strong className="font-playfair text-xl font-black text-[#6B1F2A] block mt-1 tabular-nums">
                    {formatCurrency(ordersTotalCost)}
                  </strong>
                  <span className="text-[10px] text-[#6B1F2A]/60 block mt-0.5">
                    {isRtl ? "تكلفة شراء البضاعة المباعة" : "Cost of goods sold"}
                  </span>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
                  <span className="text-[11px] font-bold text-emerald-800 block truncate">
                    {isRtl ? "إجمالي صافي ربح الطلبات" : "Total Orders Net Profit"}
                  </span>
                  <strong className={`font-playfair text-xl font-black block mt-1 tabular-nums ${ordersTotalProfit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {formatCurrency(ordersTotalProfit)}
                  </strong>
                  <span className="text-[10px] text-emerald-700/80 block mt-0.5">
                    {isRtl ? `متوسط ربح الطلب: ${formatCurrency(ordersAvgProfit)}` : `Avg profit / order: ${formatCurrency(ordersAvgProfit)}`}
                  </span>
                </div>

                <div className="rounded-2xl border border-[#D8B46A]/40 bg-[#FFFDF5] p-4 shadow-xs">
                  <span className="text-[11px] font-bold text-[#942E3A] block truncate">
                    {isRtl ? "هامش ربح الطلبات %" : "Orders Profit Margin %"}
                  </span>
                  <strong className="font-playfair text-xl font-black text-[#942E3A] block mt-1 tabular-nums">
                    {ordersMarginPct}%
                  </strong>
                  <span className="text-[10px] text-[#6B1F2A]/60 block mt-0.5">
                    {isRtl ? "صافي الربح ÷ صافي المبيعات" : "Net profit / net sales"}
                  </span>
                </div>
              </div>
            );
          })()}

          <div className="bg-white p-3 rounded-2xl border border-[#942E3A]/10">
            <div className="relative w-full">
              <Search className={`pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#D8B46A] ${isRtl ? "right-3" : "left-3"}`} />
              <input
                type="text"
                placeholder={isRtl ? "البحث عن طلب برقم الطلب أو اسم العميل..." : "Search orders by number or customer name..."}
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className={`w-full rounded-xl border border-[#942E3A]/20 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A] ${isRtl ? "pr-9 pl-3 text-right" : "pl-9 pr-3 text-left"}`}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#942E3A]/10 bg-white p-4 shadow-xs overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="border-b border-[#942E3A]/15 bg-[#FFF9EB]/50 text-[11px] font-bold text-[#6B1F2A]/80">
                <tr>
                  <th className="px-3 py-2.5 text-start whitespace-nowrap">{isRtl ? "رقم الطلب" : "Order #"}</th>
                  <th className="px-3 py-2.5 text-start whitespace-nowrap">{isRtl ? "العميل" : "Customer"}</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">{isRtl ? "الحالة" : "Status"}</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">{isRtl ? "صافي المبيعات" : "Order Net Sales"}</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">{isRtl ? "الخصم" : "Discount"}</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">{isRtl ? "جملة المنتج" : "Product Cost"}</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">{isRtl ? "صافي الربح" : "Net Profit"}</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">{isRtl ? "الهامش %" : "Margin %"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#942E3A]/10">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-[#6B1F2A]/60">
                      {ordersProfit.length === 0
                        ? (isRtl ? "لا توجد طلبات مسلّمة في الفترة المحددة." : "No delivered orders in the selected period.")
                        : (isRtl ? "لا توجد طلبات مطابقة للبحث الحالي." : "No orders match the current search.")}
                    </td>
                  </tr>
                ) : filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#FFF9EB]/50 transition">
                    <td className="px-3 py-3 text-start font-bold text-[#942E3A] whitespace-nowrap">
                      <Link href={`/admin/orders/${order.id}`} className="hover:underline inline-flex items-center gap-1">
                        <span>{order.orderNumber}</span>
                        <ArrowUpRight className="h-3 w-3 text-[#D8B46A]" />
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-start text-[#6B1F2A] whitespace-nowrap">{order.customerName}</td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <span className="inline-block rounded-md bg-[#FFF9EB] px-2.5 py-0.5 text-[10px] font-bold text-[#942E3A]">
                        {order.status === "delivered" ? (isRtl ? "تم التسليم" : "delivered") : order.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center font-bold text-[#942E3A] whitespace-nowrap tabular-nums">{formatCurrency(order.totalPrice)}</td>
                    <td className="px-3 py-3 text-center text-red-600 whitespace-nowrap tabular-nums">{formatCurrency(order.discountAmount)}</td>
                    <td className="px-3 py-3 text-center text-[#6B1F2A] whitespace-nowrap tabular-nums">{formatCurrency(order.itemsCost)}</td>
                    <td className={`px-3 py-3 text-center font-black whitespace-nowrap tabular-nums ${order.orderProfit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {formatCurrency(order.orderProfit)}
                    </td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                          order.profitMargin >= 30
                            ? "bg-green-100 text-green-800"
                            : order.profitMargin >= 15
                            ? "bg-[#D8B46A]/20 text-[#942E3A]"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {order.profitMargin}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: PROJECTIONS & FORECASTING */}
      {activeTab === "forecasting" && (
        <div className="space-y-4">
          <div>
          <h2 className="font-playfair text-lg font-bold text-[#942E3A]">Financial Projections & Stock Replenishment</h2>
            <p className="text-xs text-[#6B1F2A]/70">Forecast restock costs and future sales run-rate.</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Low Stock Restock Estimator */}
            <div className="rounded-2xl border border-[#942E3A]/10 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-[#D8B46A]" />
                <h3 className="font-playfair text-base font-bold text-[#942E3A]">
                  {isRtl ? "تقدير إعادة تخزين المنتجات منخفضة المخزون" : "Low Stock Restock Estimator"}
                </h3>
              </div>
              <p className="text-xs text-[#6B1F2A]/70">
                {isRtl ? "النقدية التقديرية المطلوبة لإعادة تخزين المنتجات التي وصلت إلى حد المخزون المنخفض أو أقل." : "Estimated cash required to replenish items currently at or below their low stock limit."}
              </p>

              <div className="rounded-xl bg-[#FFF9EB] p-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span>{isRtl ? "عدد المنتجات منخفضة المخزون:" : "Low Stock Items Count:"}</span>
                  <strong>{inventoryStats.lowStockItemsCount} {isRtl ? "منتج" : "items"}</strong>
                </div>
                <div className="flex justify-between border-t border-[#D8B46A]/30 pt-2 text-[#942E3A] font-bold">
                  <span>{isRtl ? "تكلفة إعادة التخزين التقديرية:" : "Estimated Replenishment Cost:"}</span>
                  <strong className="text-base">{formatCurrency(inventoryStats.lowStockReplenishmentCost)}</strong>
                </div>
              </div>

              <Link
                href="/admin/inventory"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#942E3A] hover:underline"
              >
                <span>{isRtl ? "عرض إدارة المخزون" : "View Inventory Management"}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Sales Velocity Run-Rate */}
            <div className="rounded-2xl border border-[#942E3A]/10 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#D8B46A]" />
                <h3 className="font-playfair text-base font-bold text-[#942E3A]">
                  {isRtl ? "توقعات المبيعات" : "Sales Run-Rate Projections"}
                </h3>
              </div>
              <p className="text-xs text-[#6B1F2A]/70">
                {isRtl ? "الإيرادات الشهرية المتوقعة بناءً على متوسط معدل الطلبات النشطة." : "Projected monthly revenue based on active average order velocity."}
              </p>

              <div className="rounded-xl bg-[#FFF9EB] p-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span>{isRtl ? "مبيعات الفترة الحالية:" : "Current Period Sales:"}</span>
                  <strong>{formatCurrency(summary.totalSales)}</strong>
                </div>
                <div className="flex justify-between border-t border-[#D8B46A]/30 pt-2 text-[#942E3A] font-bold">
                  <span>{isRtl ? "المبيعات الشهرية المتوقعة:" : "Projected Monthly Run-Rate:"}</span>
                  <strong className="text-base">{formatCurrency(summary.totalSales * 1.25)}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD & EDIT TRANSACTION MODAL (EXPENSES & INCOME) */}
      {(isAddExpenseOpen || editingExpense) && (
        <div dir={isRtl ? "rtl" : "ltr"} className="fixed inset-0 z-50 flex items-center justify-center bg-[#8B7CC7]/45 backdrop-blur-[2px] p-4 text-start">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#942E3A]/10 pb-3">
              <h3 className="font-playfair text-base font-bold text-[#942E3A]">
                {editingExpense
                  ? (isRtl ? "تعديل الحركة المالية" : "Edit Financial Transaction")
                  : (isRtl ? "إضافة حركة مالية جديدة" : "Add New Transaction")}
              </h3>
              <button
                onClick={() => {
                  setIsAddExpenseOpen(false);
                  setEditingExpense(null);
                  setErrorMsg(null);
                }}
                className="text-[#6B1F2A]/60 hover:text-[#942E3A] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && <div className="rounded-lg bg-red-50 p-2.5 text-xs font-bold text-red-700">{errorMsg}</div>}

            {/* Type Selector Tabs */}
            <div className={`grid gap-1.5 bg-[#FFF9EB] p-1 rounded-xl border border-[#D8B46A]/30 ${editingExpense ? "grid-cols-2" : "grid-cols-3"}`}>
              <button
                type="button"
                onClick={() => {
                  setModalTransactionType("expense");
                  if (!editingExpense) setModalCategory("other");
                  setErrorMsg(null);
                }}
                className={`py-2 px-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                  modalTransactionType === "expense"
                    ? "bg-rose-700 text-white shadow-xs"
                    : "text-[#6B1F2A]/70 hover:text-rose-700"
                }`}
              >
                {isRtl ? "مصروف (تكلفة)" : "Expense"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalTransactionType("income");
                  if (!editingExpense) setModalCategory("other_income");
                  setErrorMsg(null);
                }}
                className={`py-2 px-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                  modalTransactionType === "income"
                    ? "bg-emerald-700 text-white shadow-xs"
                    : "text-[#6B1F2A]/70 hover:text-emerald-700"
                }`}
              >
                {isRtl ? "إيراد / دخل" : "Income"}
              </button>
              {!editingExpense && (
                <button
                  type="button"
                  onClick={() => {
                    setModalTransactionType("supplier_payment");
                    setErrorMsg(null);
                  }}
                  className={`py-2 px-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                    modalTransactionType === "supplier_payment"
                      ? "bg-[#942E3A] text-[#FFF9EB] shadow-xs"
                      : "text-[#6B1F2A]/70 hover:text-[#942E3A]"
                  }`}
                >
                  {isRtl ? "سداد تاجر" : "Supplier Pay"}
                </button>
              )}
            </div>

            {modalTransactionType === "supplier_payment" && !editingExpense ? (
              <form onSubmit={handleAddSupplierPayment} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">
                    {isRtl ? "اختر التاجر / المورد *" : "Select Supplier *"}
                  </label>
                  <select
                    required
                    value={selectedSupplierId}
                    onChange={(e) => {
                      setSelectedSupplierId(e.target.value);
                      setSupplierPayAmount("");
                      setErrorMsg(null);
                    }}
                    className="w-full rounded-xl border border-[#942E3A]/20 bg-[#FFF9EB]/60 p-2.5 text-xs font-bold text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  >
                    {!sortedSuppliersDebt.length && (
                      <option value="">{isRtl ? "لا يوجد موردون" : "No suppliers"}</option>
                    )}
                    {sortedSuppliersDebt.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.name} —{" "}
                        {sup.totalRemaining > 0.005
                          ? (isRtl ? `متبقي ${formatCurrency(sup.totalRemaining)}` : `Due ${formatCurrency(sup.totalRemaining)}`)
                          : (isRtl ? "خالص" : "Settled")}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedSupplierDebt && (
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#D8B46A]/45 bg-[#FFF9EB]/70 p-2.5 text-[11px]">
                    <div>
                      <span className="block text-[9px] text-[#6B1F2A]/60">{isRtl ? "إجمالي الفواتير" : "Total Purchases"}</span>
                      <strong className="font-bold text-[#942E3A]">{formatCurrency(selectedSupplierDebt.totalPurchases)}</strong>
                    </div>
                    <div>
                      <span className="block text-[9px] text-[#6B1F2A]/60">{isRtl ? "المدفوع" : "Paid"}</span>
                      <strong className="font-bold text-emerald-700">{formatCurrency(selectedSupplierDebt.totalPaid)}</strong>
                    </div>
                    <div>
                      <span className="block text-[9px] text-[#6B1F2A]/60">{isRtl ? "المتبقي عليك" : "Remaining Debt"}</span>
                      <strong className={selectedSupplierDebt.totalRemaining > 0.005 ? "font-black text-rose-700" : "font-bold text-emerald-700"}>
                        {formatCurrency(selectedSupplierDebt.totalRemaining)}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[9px] text-[#6B1F2A]/60">{isRtl ? "فواتير مفتوحة" : "Open Invoices"}</span>
                      <strong className="font-bold text-[#942E3A]">{formatNumber(selectedSupplierDebt.openInvoicesCount)}</strong>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="font-bold text-[#6B1F2A]">{isRtl ? "المبلغ المدفوع *" : "Amount *"}</label>
                      {selectedSupplierDebt && selectedSupplierDebt.totalRemaining > 0.005 && (
                        <button
                          type="button"
                          onClick={() => setSupplierPayAmount(String(Number(selectedSupplierDebt.totalRemaining.toFixed(2))))}
                          className="rounded bg-[#FFF9EB] px-1.5 py-0.5 text-[9px] font-bold text-[#942E3A] border border-[#D8B46A]/50 hover:bg-[#F2DFC0] cursor-pointer"
                        >
                          {isRtl ? "سداد الكل" : "Pay all"}
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={selectedSupplierDebt?.totalRemaining || undefined}
                      required
                      disabled={!selectedSupplierDebt || selectedSupplierDebt.totalRemaining <= 0.005}
                      value={supplierPayAmount}
                      onChange={(e) => setSupplierPayAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs font-bold text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A] disabled:bg-stone-100"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "التاريخ" : "Date"}</label>
                    <input
                      type="date"
                      value={supplierPayDate}
                      onChange={(e) => setSupplierPayDate(e.target.value)}
                      className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">
                    {isRtl ? "الخصم من حساب *" : "Deduct from Account *"}
                  </label>
                  <select
                    value={modalPaymentAccount}
                    onChange={(e) => setModalPaymentAccount(e.target.value)}
                    className="w-full rounded-xl border border-[#942E3A]/20 bg-[#FFF9EB]/60 p-2.5 text-xs font-bold text-[#942E3A] focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  >
                    <option value="cash">{isRtl ? "الرصيد النقدي" : "Cash Vault"}</option>
                    <option value="instapay_visa">InstaPay / Visa</option>
                    <option value="wallet">{isRtl ? "المحافظ الإلكترونية (E-Wallets)" : "E-Wallets"}</option>
                  </select>
                </div>

                {supplierFifoPreview.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 space-y-1">
                    <p className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isRtl ? "توزيع تلقائي على أقدم الفواتير:" : "FIFO invoice allocation:"}</span>
                    </p>
                    {supplierFifoPreview.map((item) => (
                      <div key={item.invoiceId} className="flex items-center justify-between text-[11px] text-[#6B1F2A]">
                        <span className="font-bold text-[#942E3A]">{item.invoiceNumber}</span>
                        <span>
                          + {formatCurrency(item.applied)}{" "}
                          <span className="text-[10px] text-[#6B1F2A]/65">
                            ({item.remainingAfter <= 0.005 ? (isRtl ? "تكتمل" : "settled") : (isRtl ? `متبقي ${formatCurrency(item.remainingAfter)}` : `${formatCurrency(item.remainingAfter)} left`)})
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "ملاحظات إضافية" : "Additional Notes"}</label>
                  <textarea
                    rows={2}
                    value={supplierPayNotes}
                    onChange={(e) => setSupplierPayNotes(e.target.value)}
                    placeholder={isRtl ? "أي تفاصيل أو ملاحظات عن الدفعة..." : "Payment notes..."}
                    className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  />
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddExpenseOpen(false);
                      setErrorMsg(null);
                    }}
                    className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-50 cursor-pointer"
                  >
                    {isRtl ? "إلغاء" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    disabled={isPending || !selectedSupplierDebt || selectedSupplierDebt.totalRemaining <= 0.005}
                    className="rounded-xl bg-[#942E3A] px-5 py-2 text-xs font-bold text-[#FFF9EB] shadow-md transition hover:bg-[#7A242F] disabled:opacity-50 cursor-pointer"
                  >
                    {isPending ? (isRtl ? "جارٍ الحفظ..." : "Saving...") : (isRtl ? "تأكيد سداد التاجر" : "Confirm Supplier Payment")}
                  </button>
                </div>
              </form>
            ) : (
            <form onSubmit={editingExpense ? handleUpdateExpense : handleAddExpense} className="space-y-3 text-xs">
              <input type="hidden" name="type" value={modalTransactionType} />

              <div>
                <label className="block font-bold text-[#6B1F2A] mb-1">
                  {isRtl ? "بيان/عنوان الحركة *" : "Transaction Title *"}
                </label>
                <input
                  name="title"
                  required
                  defaultValue={editingExpense?.title || ""}
                  placeholder={
                    modalTransactionType === "expense"
                      ? (isRtl ? "مثال: تمويل حملة إعلانات فيسبوك" : "e.g., Facebook Ads Campaign")
                      : (isRtl ? "مثال: إيداع رأس مال إضافي" : "e.g., Additional Capital Deposit")
                  }
                  className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "المبلغ (EGP) *" : "Amount (EGP) *"}</label>
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    required
                    defaultValue={editingExpense?.amount || ""}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "التاريخ" : "Date"}</label>
                  <input
                    name="date"
                    type="date"
                    defaultValue={
                      editingExpense
                        ? new Date(editingExpense.date).toISOString().slice(0, 10)
                        : new Date().toISOString().slice(0, 10)
                    }
                    className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  />
                </div>
              </div>

              {/* Modal Category Custom Dropdown */}
              <div>
                <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "الفئة *" : "Category *"}</label>
                <input type="hidden" name="category" value={modalCategory} />

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsModalCategoryDropdownOpen(!isModalCategoryDropdownOpen)}
                    className="w-full flex items-center justify-between rounded-xl border border-[#942E3A]/20 bg-[#FFF9EB]/60 p-2.5 text-xs font-bold text-[#942E3A] hover:border-[#942E3A] transition cursor-pointer"
                  >
                    <span>
                      {isRtl
                        ? (modalCategory === "capital" ? "رأس مال / استثمارات"
                          : modalCategory === "external_profit" ? "أرباح خارجية"
                          : modalCategory === "supplier_refund" ? "استرداد ومرتجعات توريد"
                          : modalCategory === "other_income" ? "إيرادات أخرى"
                          : modalCategory === "marketing" ? "التسويق والإعلانات"
                          : modalCategory === "shipping_ops" ? "اللوجستيات والشحن"
                          : modalCategory === "packaging" ? "الحقائب والتغليف"
                          : modalCategory === "utilities" ? "الخدمات والمرافق"
                          : modalCategory === "salaries" ? "الرواتب والعمولات"
                          : modalCategory === "purchase_invoice" ? "فواتير الشراء والتوريد"
                          : "مصروفات أخرى")
                        : modalCategory}
                    </span>
                    <ChevronDown className={`h-4 w-4 text-[#D8B46A] transition-transform ${isModalCategoryDropdownOpen ? "rotate-180" : ""}`} />
                  </button>

                  {isModalCategoryDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsModalCategoryDropdownOpen(false)} />
                      <div
                        onWheel={(e) => e.stopPropagation()}
                        onTouchMove={(e) => e.stopPropagation()}
                        className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl border border-[#942E3A]/15 bg-white p-1.5 shadow-xl space-y-1 text-xs max-h-52 overflow-y-auto overscroll-contain touch-pan-y [scrollbar-width:thin] [::-webkit-scrollbar]:w-1.5 [::-webkit-scrollbar-thumb]:bg-[#D8B46A] [::-webkit-scrollbar-thumb]:rounded-full"
                      >
                        {(modalTransactionType === "expense"
                          ? [
                              { id: "marketing", ar: "التسويق والإعلانات", en: "Marketing & Ads" },
                              { id: "shipping_ops", ar: "اللوجستيات والشحن", en: "Shipping & Operations" },
                              { id: "packaging", ar: "الحقائب والتغليف", en: "Bags & Packaging" },
                              { id: "utilities", ar: "الخدمات والمرافق", en: "Utilities & Services" },
                              { id: "salaries", ar: "الرواتب والعمولات", en: "Salaries & Commissions" },
                              { id: "purchase_invoice", ar: "فواتير الشراء والتوريد", en: "Purchase Invoices" },
                              { id: "other", ar: "مصروفات أخرى", en: "Other Expenses" },
                            ]
                          : [
                              { id: "capital", ar: "رأس مال / استثمارات", en: "Capital / Investment" },
                              { id: "external_profit", ar: "أرباح خارجية", en: "External Profits" },
                              { id: "supplier_refund", ar: "استرداد ومرتجعات توريد", en: "Supplier Refunds" },
                              { id: "other_income", ar: "إيرادات أخرى", en: "Other Income" },
                            ]
                        ).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setModalCategory(item.id);
                              setIsModalCategoryDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-start transition cursor-pointer ${
                              modalCategory === item.id
                                ? (modalTransactionType === "income" ? "bg-emerald-700 text-white font-bold" : "bg-[#942E3A] text-white font-bold")
                                : "text-[#6B1F2A] hover:bg-[#FFF9EB]"
                            }`}
                          >
                            <span>{isRtl ? item.ar : item.en}</span>
                            {modalCategory === item.id && <Check className="h-4 w-4 text-[#D8B46A]" />}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Modal Payment Account Custom Dropdown */}
              <div>
                <label className="block font-bold text-[#6B1F2A] mb-1">
                  {modalTransactionType === "expense"
                    ? (isRtl ? "الخصم من حساب *" : "Deduct from Account *")
                    : (isRtl ? "الإيداع في حساب *" : "Deposit into Account *")}
                </label>
                <input type="hidden" name="paymentAccount" value={modalPaymentAccount} />

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsModalAccountDropdownOpen(!isModalAccountDropdownOpen)}
                    className="w-full flex items-center justify-between rounded-xl border border-[#942E3A]/20 bg-[#FFF9EB]/60 p-2.5 text-xs font-bold text-[#942E3A] hover:border-[#942E3A] transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      {modalPaymentAccount === "cash" && <Wallet className="h-4 w-4 text-[#D8B46A]" />}
                      {modalPaymentAccount === "instapay_visa" && <CreditCard className="h-4 w-4 text-[#D8B46A]" />}
                      {modalPaymentAccount === "wallet" && <Building2 className="h-4 w-4 text-[#D8B46A]" />}
                      <span>
                        {modalPaymentAccount === "cash"
                          ? (isRtl ? "الرصيد النقدي" : "Cash Vault")
                          : modalPaymentAccount === "instapay_visa"
                          ? "InstaPay / Visa"
                          : (isRtl ? "المافظ الإلكترونية (E-Wallets)" : "E-Wallets")}
                      </span>
                    </div>
                    <ChevronDown className={`h-4 w-4 text-[#D8B46A] transition-transform ${isModalAccountDropdownOpen ? "rotate-180" : ""}`} />
                  </button>

                  {isModalAccountDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsModalAccountDropdownOpen(false)} />
                      <div
                        onWheel={(e) => e.stopPropagation()}
                        onTouchMove={(e) => e.stopPropagation()}
                        className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-2xl border border-[#942E3A]/15 bg-white p-1.5 shadow-xl space-y-1 text-xs max-h-52 overflow-y-auto overscroll-contain touch-pan-y [scrollbar-width:thin] [::-webkit-scrollbar]:w-1.5 [::-webkit-scrollbar-thumb]:bg-[#D8B46A] [::-webkit-scrollbar-thumb]:rounded-full"
                      >
                        {[
                          { id: "cash", ar: "الرصيد النقدي", en: "Cash Vault", icon: Wallet },
                          { id: "instapay_visa", ar: "InstaPay / Visa", en: "InstaPay / Visa", icon: CreditCard },
                          { id: "wallet", ar: "المحافظ الإلكترونية (E-Wallets)", en: "E-Wallets", icon: Building2 },
                        ].map((acc) => {
                          const IconComp = acc.icon;
                          const isSel = modalPaymentAccount === acc.id;
                          return (
                            <button
                              key={acc.id}
                              type="button"
                              onClick={() => {
                                setModalPaymentAccount(acc.id);
                                setIsModalAccountDropdownOpen(false);
                              }}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-start transition cursor-pointer ${
                                isSel
                                  ? "bg-[#942E3A] text-white font-bold"
                                  : "text-[#6B1F2A] hover:bg-[#FFF9EB]"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <IconComp className={`h-4 w-4 ${isSel ? "text-[#D8B46A]" : "text-[#942E3A]/70"}`} />
                                <span>{isRtl ? acc.ar : acc.en}</span>
                              </div>
                              {isSel && <Check className="h-4 w-4 text-[#D8B46A]" />}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "ملاحظات إضافية" : "Additional Notes"}</label>
                <textarea
                  name="notes"
                  rows={2}
                  defaultValue={editingExpense?.notes || ""}
                  placeholder={isRtl ? "أي تفاصيل أو ملاحظات إضافية..." : "Detailed notes..."}
                  className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddExpenseOpen(false);
                    setEditingExpense(null);
                    setErrorMsg(null);
                  }}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-50 cursor-pointer"
                >
                  {isRtl ? "إلغاء" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className={`rounded-xl px-5 py-2 text-xs font-bold text-white shadow-md transition cursor-pointer ${
                    modalTransactionType === "income"
                      ? "bg-emerald-700 hover:bg-emerald-800"
                      : "bg-rose-700 hover:bg-rose-800"
                  }`}
                >
                  {isPending
                    ? (isRtl ? "جارٍ الحفظ..." : "Saving...")
                    : editingExpense
                    ? (isRtl ? "حفظ التعديلات" : "Update Transaction")
                    : modalTransactionType === "income"
                    ? (isRtl ? "حفظ الإيراد" : "Save Income")
                    : (isRtl ? "حفظ المصروف" : "Save Expense")}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>
      )}

      {/* ACCOUNT TRANSFER MODAL */}
      {isTransferOpen && (
        <div dir={isRtl ? "rtl" : "ltr"} className="fixed inset-0 z-50 flex items-center justify-center bg-[#8B7CC7]/45 backdrop-blur-[2px] p-4 text-start">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#942E3A]/10 pb-3">
              <h3 className="font-playfair text-base font-bold text-[#942E3A]">{isRtl ? "تحويل بين الحسابات" : "Transfer Between Accounts"}</h3>
              <button onClick={() => setIsTransferOpen(false)} className="text-[#6B1F2A]/60 hover:text-[#942E3A]">
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && <div className="mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-700">{errorMsg}</div>}

            <form onSubmit={handleCreateTransfer} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "من حساب" : "From Account"}</label>
                  <select
                    name="fromAccount"
                    defaultValue="cash"
                    className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  >
                    <option value="cash">Cash on Hand</option>
                    <option value="instapay_visa">InstaPay / Visa</option>
                    <option value="wallet">E-Wallets</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "إلى حساب" : "To Account"}</label>
                  <select
                    name="toAccount"
                    defaultValue="instapay_visa"
                    className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  >
                    <option value="cash">Cash on Hand</option>
                    <option value="instapay_visa">InstaPay / Visa</option>
                    <option value="wallet">E-Wallets</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "مبلغ التحويل (EGP) *" : "Transfer Amount (EGP) *"}</label>
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "رسوم / ضريبة التحويل (EGP)" : "Transfer Fee / Tax (EGP)"}</label>
                  <input
                    name="fee"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                  />
                </div>
              </div>


              <div>
                <label className="block font-bold text-[#6B1F2A] mb-1">{isRtl ? "ملاحظات / السبب" : "Notes / Reason"}</label>
                <textarea
                  name="notes"
                  rows={2}
                  placeholder="e.g., Deposited cash to bank account..."
                  className="w-full rounded-xl border border-[#942E3A]/20 p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#942E3A]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsTransferOpen(false)}
                  className="rounded-xl border border-gray-300 px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-xl bg-[#942E3A] px-4 py-2 text-xs font-bold text-[#FFF9EB] hover:bg-[#7A242F]"
                >
                  {isPending ? "Processing..." : "Execute Transfer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
