"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { nextSkuFromValues } from "@/lib/sku";

type InvoiceItemInput = {
  invoiceItemId?: string;
  variantId: string;
  productId?: string;
  variantSize?: string;
  quantity: number;
  wholesalePrice: number;
  retailPrice: number;
  notes?: string;
};

type NewProductVariantInput = {
  size: string;
  stock: number;
  price?: number | string;
  compareAtPrice?: number | string | null;
  wholesalePrice?: number | string | null;
  additionalCost?: number | string | null;
};

type NewProductInput = {
  name: string;
  sku: string;
  skuAuto?: boolean;
  category: string;
  description?: string;
  subcategory?: string;
  brand?: string;
  color?: string;
  material?: string;
  price: string | number;
  compareAtPrice?: string | number;
  wholesalePrice?: string | number;
  additionalCost?: string | number;
  supplierId?: string;
  badge?: string;
  featured?: boolean;
  bestSeller?: boolean;
  lowStockLimit: string | number;
  images?: string[];
  status?: string;
  variants: NewProductVariantInput[];
  reviews?: { customerName: string; rating: number; body: string }[];
  relatedProductIds?: string[];
};

async function createSupplierRecord(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") || "").trim();
  const phone = String(formData.get("phone") || "").trim() || null;
  const email = String(formData.get("email") || "").trim() || null;
  const address = String(formData.get("address") || "").trim() || null;
  const notes = String(formData.get("notes") || "").trim() || null;
  if (!name) throw new Error("Supplier name is required.");
  const supplier = await prisma.supplier.create({
    data: { name, phone, email, address, notes },
  });
  return supplier;
}

export async function createSupplierAction(formData: FormData) {
  await createSupplierRecord(formData);
  revalidatePath("/admin/suppliers");
  revalidatePath("/admin/products/new");
}

export async function createSupplierWithResultAction(formData: FormData) {
  const supplier = await createSupplierRecord(formData);
  revalidatePath("/admin/suppliers");
  revalidatePath("/admin/products/new");
  return { id: supplier.id, name: supplier.name };
}

export async function deleteSupplierAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") || "");
  if (!id) throw new Error("Supplier id is required.");
  const count = await prisma.purchaseInvoice.count({ where: { supplierId: id } });
  if (count > 0) {
    throw new Error(`Cannot delete supplier with ${count} existing purchase invoice(s).`);
  }
  await prisma.supplier.delete({ where: { id } });
  revalidatePath("/admin/suppliers");
  revalidatePath("/admin/products");
}

function parseInvoiceItems(value: FormDataEntryValue | null): InvoiceItemInput[] {
  try {
    const items: unknown = JSON.parse(String(value || "[]"));
    if (!Array.isArray(items)) throw new Error();
    return items as InvoiceItemInput[];
  } catch {
    throw new Error("Invoice products are invalid.");
  }
}

function parseNewProducts(value: FormDataEntryValue | null, legacyValue: FormDataEntryValue | null): NewProductInput[] {
  const rawValue = value && String(value).trim() ? value : legacyValue;
  if (!rawValue || !String(rawValue).trim()) return [];
  try {
    const parsed = JSON.parse(String(rawValue)) as NewProductInput | NewProductInput[];
    if (Array.isArray(parsed)) return parsed;
    if (!parsed || typeof parsed !== "object") throw new Error();
    return [parsed];
  } catch {
    throw new Error("New products data is invalid.");
  }
}

function optionalInvoiceNumber(value: string | number | null | undefined) {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const number = Number(text);
  if (!Number.isFinite(number) || number < 0) throw new Error("New product prices must be valid.");
  return number;
}

function validateNewProducts(newProducts: NewProductInput[]) {
  for (const newProduct of newProducts) {
    const productPrice = Number(newProduct.price);
    const lowStockLimit = Number(newProduct.lowStockLimit);
    if (!newProduct.name?.trim() || !newProduct.sku?.trim() || !["shoes", "bags", "perfumes", "accessories"].includes(newProduct.category) || !Number.isFinite(productPrice) || productPrice < 0) throw new Error("New product details are incomplete.");
    if (!Number.isInteger(lowStockLimit) || lowStockLimit < 0) throw new Error("New product low-stock warning is invalid.");
    if (!Array.isArray(newProduct.variants) || !newProduct.variants.length || newProduct.variants.some((variant) => !variant.size?.trim() || !Number.isInteger(Number(variant.stock)) || Number(variant.stock) < 0)) throw new Error("New product stock variants are incomplete.");
    if (!newProduct.variants.some((variant) => Number(variant.stock) > 0)) throw new Error("Add at least one unit for each new product.");
  }
}

type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function createNewProductsInTx(
  tx: PrismaTx,
  newProducts: NewProductInput[],
  supplierId: string,
  usedSkus: Set<string>,
) {
  const createdVariants: Array<Awaited<ReturnType<typeof tx.productVariant.create>> & { product: Awaited<ReturnType<typeof tx.product.create>> }> = [];
  const createdInvoiceItems: InvoiceItemInput[] = [];

  for (const newProduct of newProducts) {
    const sku = newProduct.skuAuto
      ? nextSkuFromValues(newProduct.category, Array.from(usedSkus))
      : newProduct.sku.trim().toUpperCase();
    if (usedSkus.has(sku)) throw new Error(`SKU ${sku} is already in use.`);
    usedSkus.add(sku);
    const createdProduct = await tx.product.create({
      data: {
        name: newProduct.name.trim(),
        sku,
        category: newProduct.category,
        description: newProduct.description?.trim() || null,
        subcategory: newProduct.subcategory?.trim() || null,
        brand: newProduct.brand?.trim() || null,
        color: newProduct.color?.trim() || null,
        material: newProduct.material?.trim() || null,
        price: Number(newProduct.price),
        compareAtPrice: optionalInvoiceNumber(newProduct.compareAtPrice),
        wholesalePrice: optionalInvoiceNumber(newProduct.wholesalePrice),
        additionalCost: optionalInvoiceNumber(newProduct.additionalCost),
        supplierId: newProduct.supplierId?.trim() || supplierId,
        badge: newProduct.badge?.trim() || null,
        featured: Boolean(newProduct.featured),
        bestSeller: Boolean(newProduct.bestSeller),
        lowStockLimit: Number(newProduct.lowStockLimit),
        images: Array.isArray(newProduct.images) ? newProduct.images : [],
        status: newProduct.status === "archived" ? "archived" : "active",
        variants: {
          create: newProduct.variants.map((variant) => ({
            size: variant.size.trim(),
            stock: 0,
            price: newProduct.category === "perfumes" ? optionalInvoiceNumber(variant.price) : null,
            compareAtPrice: newProduct.category === "perfumes" ? optionalInvoiceNumber(variant.compareAtPrice) : null,
            wholesalePrice: newProduct.category === "perfumes" ? optionalInvoiceNumber(variant.wholesalePrice) : null,
            additionalCost: newProduct.category === "perfumes" ? optionalInvoiceNumber(variant.additionalCost) : null,
          })),
        },
        reviews: {
          create: (newProduct.reviews || []).map((review) => ({
            customerName: review.customerName.trim(),
            rating: Number(review.rating),
            title: null,
            body: review.body.trim(),
            status: "approved",
          })),
        },
        relatedFrom: {
          create: (newProduct.relatedProductIds || []).map((relatedProductId) => ({ relatedProductId })),
        },
      },
      include: { variants: true },
    });
    createdVariants.push(...createdProduct.variants.map((variant) => ({ ...variant, product: createdProduct })));
    createdInvoiceItems.push(
      ...createdProduct.variants
        .map((variant, index) => {
          const input = newProduct.variants[index];
          return {
            variantId: variant.id,
            quantity: Number(input.stock),
            wholesalePrice: Number(input.wholesalePrice ?? newProduct.wholesalePrice ?? 0),
            retailPrice: Number(input.price ?? newProduct.price),
            notes: undefined,
          };
        })
        .filter((item) => item.quantity > 0),
    );
  }

  return { createdVariants, createdInvoiceItems };
}

export async function createPurchaseInvoiceAction(formData: FormData) {
  await requireAdmin();
  const supplierId = String(formData.get("supplierId") || "").trim();
  const invoiceDate = new Date(String(formData.get("invoiceDate") || ""));
  const reference = String(formData.get("reference") || "").trim() || null;
  const notes = String(formData.get("notes") || "").trim() || null;
  const shippingCost = Number(formData.get("shippingCost") || 0);
  const discount = Number(formData.get("discount") || 0);
  const items = parseInvoiceItems(formData.get("items"));
  const newProducts = parseNewProducts(formData.get("newProducts"), formData.get("newProduct"));

  const paymentMode = String(formData.get("paymentMode") || "paid").trim();
  const rawAmountPaid = Number(formData.get("amountPaid") || 0);

  if (!supplierId || Number.isNaN(invoiceDate.getTime())) throw new Error("Supplier and invoice date are required.");
  if ([shippingCost, discount].some((value) => !Number.isFinite(value) || value < 0)) throw new Error("Invoice totals must be valid positive numbers.");
  if (!["paid", "partial", "unpaid"].includes(paymentMode)) throw new Error("Invalid payment mode.");
  if (paymentMode === "partial" && (!Number.isFinite(rawAmountPaid) || rawAmountPaid < 0)) {
    throw new Error("Partial payment amount must be a valid positive number.");
  }
  if (!items.length && !newProducts.length) throw new Error("Add at least one complete invoice product.");
  if (items.some((item) => !item.variantId || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || !Number.isFinite(Number(item.wholesalePrice)) || Number(item.wholesalePrice) < 0 || !Number.isFinite(Number(item.retailPrice)) || Number(item.retailPrice) < 0)) throw new Error("Add at least one complete invoice product.");
  if (new Set(items.map((item) => item.variantId)).size !== items.length) throw new Error("Each product variant can only be added once per invoice.");
  validateNewProducts(newProducts);

  const existingVariantIds = items.filter((item) => !item.variantId.startsWith("new:")).map((item) => item.variantId);
  const variants = await prisma.productVariant.findMany({ where: { id: { in: existingVariantIds } }, include: { product: true } });
  const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier || variants.length !== existingVariantIds.length) throw new Error("Supplier or one of the selected variants no longer exists.");

  const dueDate = null;
  const invoiceNumber = `INV-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;

  const invoice = await prisma.$transaction(async (tx) => {
    let invoiceItems = [...items];
    let allVariants = [...variants];
    const virtualVariantIds = new Map<string, string>();
    const existingSkus = await tx.product.findMany({
      select: { sku: true },
    });
    const usedSkus = new Set(
      existingSkus
        .map((product) => product.sku?.trim().toUpperCase())
        .filter((sku): sku is string => Boolean(sku)),
    );

    for (const item of items.filter((candidate) => candidate.variantId.startsWith("new:"))) {
      if (!item.productId || !item.variantSize?.trim()) throw new Error("A new batch size is incomplete.");
      const product = await tx.product.findUnique({ where: { id: item.productId } });
      if (!product) throw new Error("The selected batch product no longer exists.");
      const trimmedSize = item.variantSize.trim();
      const existingVariant = await tx.productVariant.findFirst({
        where: { productId: product.id, size: trimmedSize },
        include: { product: true },
      });
      const resolvedVariant = existingVariant || await tx.productVariant.create({
        data: { productId: product.id, size: trimmedSize, stock: 0 },
        include: { product: true },
      });
      if (!allVariants.some((candidate) => candidate.id === resolvedVariant.id)) {
        allVariants = [...allVariants, resolvedVariant];
      }
      virtualVariantIds.set(item.variantId, resolvedVariant.id);
    }
    invoiceItems = invoiceItems.map((item) => ({
      ...item,
      variantId: virtualVariantIds.get(item.variantId) || item.variantId,
    }));
    if (new Set(invoiceItems.map((item) => item.variantId)).size !== invoiceItems.length) {
      throw new Error("Each product variant can only be added once per invoice.");
    }

    const { createdVariants, createdInvoiceItems } = await createNewProductsInTx(tx, newProducts, supplierId, usedSkus);
    allVariants = [...allVariants, ...createdVariants];
    invoiceItems = [...invoiceItems, ...createdInvoiceItems];

    const subtotal = invoiceItems.reduce((sum, item) => sum + Number(item.quantity) * Number(item.wholesalePrice), 0);
    const total = Math.max(0, subtotal + shippingCost - discount);
    let amountPaid = total;
    let status = "paid";
    if (paymentMode === "unpaid") {
      amountPaid = 0;
      status = total <= 0 ? "paid" : "unpaid";
    } else if (paymentMode === "partial") {
      if (rawAmountPaid > total + 0.01) {
        throw new Error("المبلغ المدفوع لا يمكن أن يتجاوز إجمالي الفاتورة.");
      }
      amountPaid = Math.min(total, Math.max(0, rawAmountPaid));
      status = amountPaid <= 0 ? (total <= 0 ? "paid" : "unpaid") : amountPaid >= total - 0.005 ? "paid" : "partial";
    }
    const created = await tx.purchaseInvoice.create({
      data: {
        invoiceNumber, supplierId, invoiceDate, dueDate, reference, notes, status, subtotal, shippingCost, discount, total, amountPaid,
        items: { create: invoiceItems.map((item) => { const variant = allVariants.find((candidate) => candidate.id === item.variantId)!; return { productId: variant.productId, variantId: variant.id, quantity: Number(item.quantity), wholesalePrice: Number(item.wholesalePrice), retailPrice: Number(item.retailPrice), lineTotal: Number(item.quantity) * Number(item.wholesalePrice), notes: item.notes?.trim() || null }; }) },
      },
      include: { items: true },
    });
    for (const item of created.items) {
      const input = invoiceItems.find((candidate) => candidate.variantId === item.variantId)!;
      const variant = allVariants.find((candidate) => candidate.id === item.variantId)!;
      await tx.productVariant.update({ where: { id: item.variantId }, data: { stock: { increment: item.quantity } } });
      await tx.inventoryLot.create({ data: { variantId: item.variantId, invoiceItemId: item.id, quantity: item.quantity, remaining: item.quantity, wholesalePrice: input.wholesalePrice, retailPrice: input.retailPrice } });
      if (variant.stock === 0) await tx.product.update({ where: { id: variant.productId }, data: { price: input.retailPrice, wholesalePrice: input.wholesalePrice } });
    }
    return created;
  }, { maxWait: 20000, timeout: 120000 });

  revalidateTag("products", "max");
  revalidatePath("/admin/suppliers");
  revalidatePath(`/admin/suppliers/${supplierId}`);
  revalidatePath("/admin/financials");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  revalidatePath("/");
  revalidatePath("/shop");
  redirect(`/admin/suppliers/invoices/${invoice.id}`);
}

export async function updatePurchaseInvoiceAction(formData: FormData) {
  await requireAdmin();

  const invoiceId = String(formData.get("invoiceId") || "").trim();
  const supplierId = String(formData.get("supplierId") || "").trim();
  const invoiceDate = new Date(String(formData.get("invoiceDate") || ""));
  const reference = String(formData.get("reference") || "").trim() || null;
  const notes = String(formData.get("notes") || "").trim() || null;
  const shippingCost = Number(formData.get("shippingCost") || 0);
  const discount = Number(formData.get("discount") || 0);
  const paymentMode = String(formData.get("paymentMode") || "").trim();
  const rawAmountPaid = Number(formData.get("amountPaid") || 0);
  const items = parseInvoiceItems(formData.get("items"));
  const newProducts = parseNewProducts(formData.get("newProducts"), formData.get("newProduct"));

  if (!invoiceId || !supplierId || Number.isNaN(invoiceDate.getTime())) {
    throw new Error("بيانات الفاتورة الأساسية غير مكتملة.");
  }
  if (!Number.isFinite(shippingCost) || shippingCost < 0 || !Number.isFinite(discount) || discount < 0) {
    throw new Error("قيمة الشحن والخصم يجب أن تكون أرقاماً صحيحة.");
  }
  if (paymentMode && !["paid", "partial", "unpaid"].includes(paymentMode)) {
    throw new Error("حالة سداد الفاتورة غير صالحة.");
  }
  if (paymentMode === "partial" && (!Number.isFinite(rawAmountPaid) || rawAmountPaid < 0)) {
    throw new Error("المبلغ المدفوع يجب أن يكون رقماً صحيحاً.");
  }
  if (!items.length && !newProducts.length) {
    throw new Error("يجب أن تحتوي الفاتورة على صنف واحد على الأقل.");
  }
  if (
    items.some(
      (item) =>
        !item.variantId ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) < 1 ||
        !Number.isFinite(Number(item.wholesalePrice)) ||
        Number(item.wholesalePrice) < 0 ||
        !Number.isFinite(Number(item.retailPrice)) ||
        Number(item.retailPrice) < 0,
    )
  ) {
    throw new Error("تأكد من صحة الكميات والأسعار في جميع البنود.");
  }
  if (new Set(items.map((item) => item.variantId)).size !== items.length) {
    throw new Error("لا يمكن تكرار نفس المقاس أكثر من مرة في نفس الفاتورة.");
  }
  validateNewProducts(newProducts);

  const existingVariantIds = items.filter((item) => !item.variantId.startsWith("new:")).map((item) => item.variantId);
  const [supplier, existing, variants] = await Promise.all([
    prisma.supplier.findUnique({ where: { id: supplierId } }),
    prisma.purchaseInvoice.findUnique({
      where: { id: invoiceId },
      include: { items: { include: { lot: true } } },
    }),
    prisma.productVariant.findMany({ where: { id: { in: existingVariantIds } }, include: { product: true } }),
  ]);

  if (!supplier) throw new Error("المورد المحدد غير موجود.");
  if (!existing) throw new Error("الفاتورة غير موجودة.");
  if (variants.length !== existingVariantIds.length) {
    throw new Error("أحد الأصناف أو المقاسات المختارة لم يعد موجوداً.");
  }

  await prisma.$transaction(async (tx) => {
    let resolvedItems = [...items];
    let allVariants = [...variants];
    const virtualVariantIds = new Map<string, string>();
    const existingSkus = await tx.product.findMany({
      select: { sku: true },
    });
    const usedSkus = new Set(
      existingSkus
        .map((product) => product.sku?.trim().toUpperCase())
        .filter((sku): sku is string => Boolean(sku)),
    );

    for (const item of items.filter((candidate) => candidate.variantId.startsWith("new:"))) {
      if (!item.productId || !item.variantSize?.trim()) {
        throw new Error("بيانات المقاس الجديد غير مكتملة.");
      }
      const product = await tx.product.findUnique({ where: { id: item.productId } });
      if (!product) throw new Error("المنتج المختار لم يعد موجوداً.");
      const trimmedSize = item.variantSize.trim();
      const existingVariant = await tx.productVariant.findFirst({
        where: { productId: product.id, size: trimmedSize },
        include: { product: true },
      });
      const resolvedVariant = existingVariant || await tx.productVariant.create({
        data: { productId: product.id, size: trimmedSize, stock: 0 },
        include: { product: true },
      });
      if (!allVariants.some((candidate) => candidate.id === resolvedVariant.id)) {
        allVariants = [...allVariants, resolvedVariant];
      }
      virtualVariantIds.set(item.variantId, resolvedVariant.id);
    }

    resolvedItems = resolvedItems.map((item) => ({
      ...item,
      variantId: virtualVariantIds.get(item.variantId) || item.variantId,
    }));
    if (new Set(resolvedItems.map((item) => item.variantId)).size !== resolvedItems.length) {
      throw new Error("لا يمكن تكرار نفس المقاس أكثر من مرة في نفس الفاتورة.");
    }

    const { createdVariants, createdInvoiceItems } = await createNewProductsInTx(tx, newProducts, supplierId, usedSkus);
    allVariants = [...allVariants, ...createdVariants];
    resolvedItems = [...resolvedItems, ...createdInvoiceItems];

    const handledIncomingIndexes = new Set<number>();

    for (const oldItem of existing.items) {
      let matchIndex = resolvedItems.findIndex(
        (candidate, idx) => !handledIncomingIndexes.has(idx) && candidate.invoiceItemId === oldItem.id,
      );
      if (matchIndex === -1) {
        matchIndex = resolvedItems.findIndex(
          (candidate, idx) => !handledIncomingIndexes.has(idx) && candidate.variantId === oldItem.variantId,
        );
      }

      const lotRemaining = oldItem.lot?.remaining ?? oldItem.quantity;
      const soldQty = Math.max(0, oldItem.quantity - lotRemaining);

      if (matchIndex === -1) {
        if (soldQty > 0) {
          throw new Error("لا يمكن حذف صنف تم بيع جزء منه بالفعل من هذه الدفعة.");
        }
        await tx.productVariant.update({
          where: { id: oldItem.variantId },
          data: { stock: { decrement: oldItem.quantity } },
        });
        if (oldItem.lot) {
          await tx.inventoryLot.delete({ where: { id: oldItem.lot.id } });
        }
        await tx.purchaseInvoiceItem.delete({ where: { id: oldItem.id } });
        continue;
      }

      handledIncomingIndexes.add(matchIndex);
      const incoming = resolvedItems[matchIndex];
      const newQty = Number(incoming.quantity);
      const newWholesale = Number(incoming.wholesalePrice);
      const newRetail = Number(incoming.retailPrice);

      if (newQty < soldQty) {
        throw new Error(`الكمية الجديدة لا يمكن أن تقل عن الكمية المباعة (${soldQty}).`);
      }

      const delta = newQty - oldItem.quantity;
      if (delta !== 0) {
        await tx.productVariant.update({
          where: { id: oldItem.variantId },
          data: { stock: { increment: delta } },
        });
      }

      await tx.purchaseInvoiceItem.update({
        where: { id: oldItem.id },
        data: {
          quantity: newQty,
          wholesalePrice: newWholesale,
          retailPrice: newRetail,
          lineTotal: newQty * newWholesale,
          notes: incoming.notes?.trim() || null,
        },
      });

      if (oldItem.lot) {
        await tx.inventoryLot.update({
          where: { id: oldItem.lot.id },
          data: {
            quantity: newQty,
            remaining: Math.max(0, lotRemaining + delta),
            wholesalePrice: newWholesale,
            retailPrice: newRetail,
          },
        });
      } else {
        await tx.inventoryLot.create({
          data: {
            variantId: oldItem.variantId,
            invoiceItemId: oldItem.id,
            quantity: newQty,
            remaining: newQty,
            wholesalePrice: newWholesale,
            retailPrice: newRetail,
          },
        });
      }
    }

    for (let index = 0; index < resolvedItems.length; index++) {
      if (handledIncomingIndexes.has(index)) continue;
      const item = resolvedItems[index];
      const variant = allVariants.find((candidate) => candidate.id === item.variantId);
      if (!variant) {
        throw new Error("أحد الأصناف المضافة غير موجود.");
      }
      const quantity = Number(item.quantity);
      const wholesalePrice = Number(item.wholesalePrice);
      const retailPrice = Number(item.retailPrice);

      const createdItem = await tx.purchaseInvoiceItem.create({
        data: {
          invoiceId,
          productId: variant.productId,
          variantId: variant.id,
          quantity,
          wholesalePrice,
          retailPrice,
          lineTotal: quantity * wholesalePrice,
          notes: item.notes?.trim() || null,
        },
      });

      await tx.productVariant.update({
        where: { id: variant.id },
        data: { stock: { increment: quantity } },
      });

      await tx.inventoryLot.create({
        data: {
          variantId: variant.id,
          invoiceItemId: createdItem.id,
          quantity,
          remaining: quantity,
          wholesalePrice,
          retailPrice,
        },
      });

      if (variant.stock === 0) {
        await tx.product.update({
          where: { id: variant.productId },
          data: { price: retailPrice, wholesalePrice },
        });
      }
    }

    const subtotal = resolvedItems.reduce(
      (sum, item) => sum + Number(item.quantity) * Number(item.wholesalePrice),
      0,
    );
    const total = Math.max(0, subtotal + shippingCost - discount);
    let nextAmountPaid = Math.min(Number(existing.amountPaid || 0), total);
    if (paymentMode === "paid") {
      nextAmountPaid = total;
    } else if (paymentMode === "unpaid") {
      nextAmountPaid = 0;
    } else if (paymentMode === "partial") {
      if (rawAmountPaid > total + 0.01) {
        throw new Error("المبلغ المدفوع لا يمكن أن يتجاوز صافي إجمالي الفاتورة.");
      }
      nextAmountPaid = Math.min(total, Math.max(0, rawAmountPaid));
    }
    const nextStatus = computeInvoiceStatus(nextAmountPaid, total);

    await tx.purchaseInvoice.update({
      where: { id: invoiceId },
      data: {
        supplierId,
        invoiceDate,
        reference,
        notes,
        shippingCost,
        discount,
        subtotal,
        total,
        amountPaid: nextAmountPaid,
        status: nextStatus,
      },
    });
  }, { maxWait: 20000, timeout: 120000 });

  revalidateTag("products", "max");
  revalidatePath("/admin/suppliers");
  revalidatePath(`/admin/suppliers/${existing.supplierId}`);
  revalidatePath(`/admin/suppliers/${supplierId}`);
  revalidatePath(`/admin/suppliers/invoices/${invoiceId}`);
  revalidatePath("/admin/financials");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  revalidatePath("/");
  revalidatePath("/shop");
  return { success: true };
}

export async function deletePurchaseInvoiceAction(invoiceId: string) {
  await requireAdmin();

  const id = String(invoiceId || "").trim();
  if (!id) throw new Error("معرّف الفاتورة مطلوب.");

  const result = await prisma.$transaction(async (tx) => {
    const invoice = await tx.purchaseInvoice.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, name: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, sku: true } },
            variant: { select: { id: true, size: true, stock: true } },
            lot: true,
          },
          orderBy: { id: "asc" },
        },
      },
    });

    if (!invoice) {
      throw new Error("الفاتورة غير موجودة أو تم حذفها بالفعل.");
    }

    // Validate stock/lot reversals before mutating anything.
    // Products and variants are NEVER deleted — only the quantities added by this invoice are reversed.
    const problems: string[] = [];
    for (const item of invoice.items) {
      const lotRemaining = item.lot ? item.lot.remaining : item.quantity;
      const soldFromLot = item.lot ? Math.max(0, item.lot.quantity - item.lot.remaining) : 0;

      if (item.lot && (soldFromLot > 0 || lotRemaining !== item.quantity)) {
        problems.push(
          `${item.product.name} (مقاس ${item.variant.size}): تم بيع ${soldFromLot} قطعة من أصل ${item.quantity} من هذه الفاتورة.`,
        );
      }

      if (item.variant.stock < item.quantity) {
        problems.push(
          `${item.product.name} (مقاس ${item.variant.size}): المخزون الحالي (${item.variant.stock}) أقل من كمية الفاتورة (${item.quantity}).`,
        );
      }
    }

    if (problems.length > 0) {
      throw new Error(
        `لا يمكن حذف الفاتورة حالياً لأن بعض الكميات تم بيعها أو تعديلها:\n- ${problems.join("\n- ")}`,
      );
    }

    // Reverse supplier payment allocations pointing to this invoice so the money returns to its payment account.
    const supplierPayments = await tx.supplierPayment.findMany({
      where: { supplierId: invoice.supplierId },
    });

    let reversedPaymentsAmount = 0;
    const affectedPaymentInvoiceIds = new Set<string>();

    for (const payment of supplierPayments) {
      const rawAllocations = Array.isArray(payment.allocations)
        ? (payment.allocations as Array<{ invoiceId?: string; invoiceNumber?: string; amount?: number }>)
        : [];
      const matching = rawAllocations.filter((a) => a?.invoiceId === invoice.id);
      if (matching.length === 0) continue;

      const removedAmount = matching.reduce((sum, a) => sum + Number(a.amount || 0), 0);
      const remainingAllocations = rawAllocations.filter((a) => a?.invoiceId !== invoice.id);
      const nextPaymentAmount = Number((Number(payment.amount) - removedAmount).toFixed(2));
      reversedPaymentsAmount += removedAmount;

      for (const a of remainingAllocations) {
        if (a?.invoiceId) affectedPaymentInvoiceIds.add(a.invoiceId);
      }

      if (remainingAllocations.length === 0 || nextPaymentAmount <= 0.005) {
        await tx.supplierPayment.delete({ where: { id: payment.id } });
      } else {
        await tx.supplierPayment.update({
          where: { id: payment.id },
          data: {
            amount: nextPaymentAmount,
            allocations: remainingAllocations,
          },
        });
      }
    }

    // Reverse stock quantities & delete inventory lots and invoice items (keeping products & variants intact).
    let totalUnitsReversed = 0;
    for (const item of invoice.items) {
      await tx.productVariant.update({
        where: { id: item.variantId },
        data: { stock: { decrement: item.quantity } },
      });
      totalUnitsReversed += item.quantity;

      if (item.lot) {
        await tx.inventoryLot.delete({ where: { id: item.lot.id } });
      }

      await tx.purchaseInvoiceItem.delete({ where: { id: item.id } });
    }

    await tx.purchaseInvoice.delete({ where: { id: invoice.id } });

    return {
      supplierId: invoice.supplierId,
      invoiceNumber: invoice.invoiceNumber,
      totalUnitsReversed,
      reversedAmountPaid: Number(invoice.amountPaid),
      reversedPaymentsAmount,
      affectedPaymentInvoiceIds: Array.from(affectedPaymentInvoiceIds),
    };
  }, { maxWait: 20000, timeout: 120000 });

  revalidateTag("products", "max");
  revalidatePath("/admin/suppliers");
  revalidatePath(`/admin/suppliers/${result.supplierId}`);
  revalidatePath("/admin/financials");
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  revalidatePath("/");
  revalidatePath("/shop");
  for (const otherInvoiceId of result.affectedPaymentInvoiceIds) {
    revalidatePath(`/admin/suppliers/invoices/${otherInvoiceId}`);
  }

  return {
    success: true,
    supplierId: result.supplierId,
    invoiceNumber: result.invoiceNumber,
    totalUnitsReversed: result.totalUnitsReversed,
    reversedAmountPaid: result.reversedAmountPaid,
    reversedPaymentsAmount: result.reversedPaymentsAmount,
  };
}

type PaymentAllocation = {
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
};

function computeInvoiceStatus(amountPaid: number, total: number) {
  if (total <= 0) return "paid";
  if (amountPaid <= 0.005) return "unpaid";
  if (amountPaid >= total - 0.005) return "paid";
  return "partial";
}

export async function recordSupplierPaymentAction(formData: FormData) {
  await requireAdmin();

  const supplierId = String(formData.get("supplierId") || "").trim();
  const amount = Number(formData.get("amount") || 0);
  const paymentAccount = String(formData.get("paymentAccount") || "cash").trim();
  const dateStr = String(formData.get("date") || "").trim();
  const notes = String(formData.get("notes") || "").trim() || null;

  if (!supplierId) throw new Error("يرجى اختيار المورد.");
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("يرجى إدخال مبلغ صحيح أكبر من صفر.");
  if (!["cash", "instapay_visa", "wallet"].includes(paymentAccount)) {
    throw new Error("حساب الدفع غير صالح.");
  }

  const date = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(date.getTime())) throw new Error("تاريخ الدفع غير صالح.");

  const result = await prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({
      where: { id: supplierId },
      include: {
        invoices: {
          orderBy: [{ invoiceDate: "asc" }, { createdAt: "asc" }],
        },
      },
    });
    if (!supplier) throw new Error("المورد غير موجود.");

    const openInvoices = supplier.invoices.filter(
      (inv) => Number(inv.total) - Number(inv.amountPaid) > 0.005,
    );
    const totalDebt = openInvoices.reduce(
      (sum, inv) => sum + Math.max(0, Number(inv.total) - Number(inv.amountPaid)),
      0,
    );

    if (totalDebt <= 0.005) {
      throw new Error("لا توجد مستحقات متبقية لهذا المورد.");
    }
    if (amount > totalDebt + 0.01) {
      throw new Error(`المبلغ المدخل أكبر من إجمالي المستحق للمورد (${totalDebt.toFixed(2)}).`);
    }

    let remainingToAllocate = Math.min(amount, totalDebt);
    const allocations: PaymentAllocation[] = [];

    for (const inv of openInvoices) {
      if (remainingToAllocate <= 0.005) break;
      const invTotal = Number(inv.total);
      const invPaid = Number(inv.amountPaid);
      const invRemaining = Math.max(0, invTotal - invPaid);
      if (invRemaining <= 0.005) continue;

      const applied = Number(Math.min(remainingToAllocate, invRemaining).toFixed(2));
      if (applied <= 0) continue;

      const newPaid = Math.min(invTotal, Number((invPaid + applied).toFixed(2)));
      const newStatus = computeInvoiceStatus(newPaid, invTotal);

      await tx.purchaseInvoice.update({
        where: { id: inv.id },
        data: {
          amountPaid: newPaid,
          status: newStatus,
        },
      });

      allocations.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        amount: applied,
      });
      remainingToAllocate = Number((remainingToAllocate - applied).toFixed(2));
    }

    await tx.supplierPayment.create({
      data: {
        supplierId,
        amount,
        paymentAccount,
        date,
        notes,
        allocations,
      },
    });

    return { allocations };
  }, { maxWait: 20000, timeout: 120000 });

  revalidatePath("/admin/suppliers");
  revalidatePath(`/admin/suppliers/${supplierId}`);
  revalidatePath("/admin/financials");
  for (const alloc of result.allocations) {
    revalidatePath(`/admin/suppliers/invoices/${alloc.invoiceId}`);
  }

  return { success: true, allocations: result.allocations };
}

export async function deleteSupplierPaymentAction(paymentId: string) {
  await requireAdmin();
  if (!paymentId) throw new Error("معرّف الدفعة مطلوب.");

  const deleted = await prisma.$transaction(async (tx) => {
    const payment = await tx.supplierPayment.findUnique({
      where: { id: paymentId },
    });
    if (!payment) return null;

    const rawAllocations = Array.isArray(payment.allocations)
      ? (payment.allocations as Array<{ invoiceId?: string; amount?: number }>)
      : [];

    for (const alloc of rawAllocations) {
      if (!alloc?.invoiceId || !alloc?.amount) continue;
      const inv = await tx.purchaseInvoice.findUnique({ where: { id: alloc.invoiceId } });
      if (!inv) continue;
      const invTotal = Number(inv.total);
      const nextPaid = Math.max(0, Number((Number(inv.amountPaid) - Number(alloc.amount)).toFixed(2)));
      const nextStatus = computeInvoiceStatus(nextPaid, invTotal);

      await tx.purchaseInvoice.update({
        where: { id: inv.id },
        data: {
          amountPaid: nextPaid,
          status: nextStatus,
        },
      });
    }

    await tx.supplierPayment.delete({ where: { id: paymentId } });
    return { supplierId: payment.supplierId, allocations: rawAllocations };
  }, { maxWait: 20000, timeout: 120000 });

  if (!deleted) return { success: true };

  revalidatePath("/admin/suppliers");
  revalidatePath(`/admin/suppliers/${deleted.supplierId}`);
  revalidatePath("/admin/financials");
  for (const alloc of deleted.allocations) {
    if (alloc?.invoiceId) revalidatePath(`/admin/suppliers/invoices/${alloc.invoiceId}`);
  }

  return { success: true };
}
