"use server";

import prisma from "@/lib/prisma";
import { requireAdmin } from "@/lib/adminAuth";
import { revalidatePath } from "next/cache";

export async function createExpenseAction(formData: FormData) {
  await requireAdmin();

  const type = ((formData.get("type") as string) || "expense").trim();
  const title = (formData.get("title") as string)?.trim();
  const amountStr = formData.get("amount") as string;
  const category = (formData.get("category") as string) || (type === "income" ? "other_income" : "other");
  const paymentAccount = (formData.get("paymentAccount") as string) || "cash";
  const dateStr = formData.get("date") as string;
  const notes = (formData.get("notes") as string)?.trim() || null;

  if (!title || !amountStr) {
    throw new Error("Title and Amount are required.");
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    throw new Error("Please enter a valid positive amount.");
  }

  const date = dateStr ? new Date(dateStr) : new Date();

  await (prisma.expense as any).create({
    data: {
      type,
      title,
      amount,
      category,
      paymentAccount,
      date,
      notes,
    },
  });

  revalidatePath("/admin/financials");
  return { success: true };
}

export async function updateExpenseAction(expenseId: string, formData: FormData) {
  await requireAdmin();

  if (!expenseId) {
    throw new Error("Transaction ID is required.");
  }

  const existing = await prisma.expense.findUnique({
    where: { id: expenseId },
  });

  if (!existing) {
    throw new Error("Transaction not found.");
  }

  const type = ((formData.get("type") as string) || (existing as any).type || "expense").trim();
  const title = (formData.get("title") as string)?.trim() || existing.title;
  const amountStr = formData.get("amount") as string;
  const category = (formData.get("category") as string) || existing.category;
  const paymentAccount = (formData.get("paymentAccount") as string) || existing.paymentAccount;
  const dateStr = formData.get("date") as string;
  const notes = formData.has("notes") ? ((formData.get("notes") as string)?.trim() || null) : existing.notes;

  const amount = amountStr ? parseFloat(amountStr) : Number(existing.amount);
  if (isNaN(amount) || amount <= 0) {
    throw new Error("Please enter a valid positive amount.");
  }

  const date = dateStr ? new Date(dateStr) : existing.date;

  await (prisma.expense as any).update({
    where: { id: expenseId },
    data: {
      type,
      title,
      amount,
      category,
      paymentAccount,
      date,
      notes,
    },
  });

  revalidatePath("/admin/financials");
  return { success: true };
}

export async function deleteExpenseAction(expenseId: string) {
  await requireAdmin();

  if (!expenseId) {
    throw new Error("Expense ID is required.");
  }

  const existing = await prisma.expense.findUnique({
    where: { id: expenseId },
  });

  if (!existing) {
    return { success: true };
  }

  await prisma.expense.delete({
    where: { id: expenseId },
  });

  revalidatePath("/admin/financials");
  return { success: true };
}

export async function createTransferAction(formData: FormData) {
  await requireAdmin();

  const fromAccount = formData.get("fromAccount") as string;
  const toAccount = formData.get("toAccount") as string;
  const amountStr = formData.get("amount") as string;
  const feeStr = formData.get("fee") as string;
  const notes = (formData.get("notes") as string)?.trim() || null;

  if (!fromAccount || !toAccount || !amountStr) {
    throw new Error("From account, To account, and Amount are required.");
  }

  if (fromAccount === toAccount) {
    throw new Error("Source and destination accounts must be different.");
  }

  const amount = parseFloat(amountStr);
  if (isNaN(amount) || amount <= 0) {
    throw new Error("Please enter a valid positive amount.");
  }

  const fee = feeStr ? Math.max(0, parseFloat(feeStr) || 0) : 0;

  await (prisma as any).accountTransfer.create({
    data: {
      fromAccount,
      toAccount,
      amount,
      fee,
      notes,
    },
  });

  revalidatePath("/admin/financials");
  return { success: true };
}

