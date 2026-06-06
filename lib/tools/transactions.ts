import { prisma } from "@/lib/prisma";
import { hashTransaction } from "@/lib/utils";

export interface TransactionInput {
  merchant: string;
  amount: number;
  date?: string;
  category: string;
  description?: string;
  source?: string;
}

export async function createTransaction(userId: string, input: TransactionInput) {
  const date = input.date ? new Date(input.date) : new Date();
  const hash = hashTransaction(
    date.toISOString().split("T")[0],
    input.amount,
    input.merchant
  );

  // Check for duplicate
  const existing = await prisma.transaction.findFirst({
    where: { userId, hash },
  });
  if (existing) {
    return {
      success: false,
      duplicate: true,
      message: `This transaction appears to already exist (${input.merchant}, $${input.amount} on ${date.toISOString().split("T")[0]}).`,
    };
  }

  const category = input.category.toLowerCase().trim();

  const tx = await prisma.transaction.create({
    data: {
      userId,
      date,
      amount: input.amount,
      merchant: input.merchant.trim(),
      category,
      description: input.description,
      source: input.source ?? "manual",
      hash,
    },
  });

  // Update monthly summary
  await updateMonthlySummary(userId, date.getFullYear(), date.getMonth() + 1, category, input.amount);

  return {
    success: true,
    message: `Recorded: ${input.merchant} — $${input.amount.toFixed(2)} on ${date.toISOString().split("T")[0]} (${input.category})`,
    transactionId: tx.id,
  };
}

async function updateMonthlySummary(userId: string, year: number, month: number, category: string, amount: number) {
  const existing = await prisma.monthlySummary.findUnique({
    where: { userId_year_month_category: { userId, year, month, category } },
  });

  if (existing) {
    await prisma.monthlySummary.update({
      where: { userId_year_month_category: { userId, year, month, category } },
      data: { total: existing.total + amount, count: existing.count + 1 },
    });
  } else {
    await prisma.monthlySummary.create({
      data: { userId, year, month, category, total: amount, count: 1 },
    });
  }
}

export async function recomputeMonthlySummaries(userId: string) {
  const transactions = await prisma.transaction.findMany({
    where: { userId, amount: { gt: 0 } },
  });

  const groups = new Map<string, { year: number; month: number; category: string; total: number; count: number }>();
  for (const tx of transactions) {
    const year = tx.date.getFullYear();
    const month = tx.date.getMonth() + 1;
    const key = `${year}-${month}-${tx.category}`;
    if (!groups.has(key)) {
      groups.set(key, { year, month, category: tx.category, total: 0, count: 0 });
    }
    const g = groups.get(key)!;
    g.total += tx.amount;
    g.count += 1;
  }

  await prisma.monthlySummary.deleteMany({ where: { userId } });
  if (groups.size > 0) {
    await prisma.monthlySummary.createMany({
      data: Array.from(groups.values()).map((g) => ({
        userId,
        year: g.year,
        month: g.month,
        category: g.category,
        total: Math.round(g.total * 100) / 100,
        count: g.count,
      })),
    });
  }
}
