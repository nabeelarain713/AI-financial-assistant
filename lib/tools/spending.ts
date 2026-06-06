import { prisma } from "@/lib/prisma";
import { getPeriodDates, formatCurrency, type Period } from "@/lib/utils";

export interface SpendingParams {
  period: Period;
  category?: string;
  merchant?: string;
  groupBy?: "category" | "merchant" | "month";
  limit?: number;
  sortBy?: "amount" | "date";
  sortOrder?: "asc" | "desc";
}

export async function querySpending(userId: string, params: SpendingParams) {
  const { startDate, endDate } = getPeriodDates(params.period);
  const limit = params.limit ?? 15;

  const where = {
    userId,
    amount: { gt: 0 }, // expenses only
    date: { gte: startDate, lte: endDate },
    ...(params.category && {
      category: { contains: params.category },
    }),
    ...(params.merchant && {
      merchant: { contains: params.merchant },
    }),
  };

  if (params.groupBy === "category") {
    const groups = await prisma.transaction.groupBy({
      by: ["category"],
      where,
      _sum: { amount: true },
      _count: { id: true },
      orderBy: { _sum: { amount: "desc" } },
    });
    const total = groups.reduce((s, g) => s + (g._sum.amount ?? 0), 0);
    return {
      period: params.period,
      startDate: startDate.toISOString().split("T")[0],
      endDate: endDate.toISOString().split("T")[0],
      totalSpend: formatCurrency(total),
      byCategory: groups.map((g) => ({
        category: g.category,
        total: formatCurrency(g._sum.amount ?? 0),
        rawTotal: g._sum.amount ?? 0,
        count: g._count.id,
        pct: total > 0 ? `${(((g._sum.amount ?? 0) / total) * 100).toFixed(1)}%` : "0%",
      })),
    };
  }

  if (params.groupBy === "merchant") {
    const groups = await prisma.transaction.groupBy({
      by: ["merchant"],
      where,
      _sum: { amount: true },
      _count: { id: true },
      orderBy: { _sum: { amount: "desc" } },
      take: limit,
    });
    return {
      period: params.period,
      byMerchant: groups.map((g) => ({
        merchant: g.merchant,
        total: formatCurrency(g._sum.amount ?? 0),
        count: g._count.id,
      })),
    };
  }

  if (params.groupBy === "month") {
    const summaries = await prisma.monthlySummary.groupBy({
      by: ["year", "month"],
      where: {
        userId,
        ...(params.category && { category: { contains: params.category } }),
        year: { gte: startDate.getFullYear() },
      },
      _sum: { total: true },
      orderBy: [{ year: "asc" }, { month: "asc" }],
    });
    return {
      monthlyTotals: summaries.map((s) => ({
        period: `${s.year}-${String(s.month).padStart(2, "0")}`,
        total: formatCurrency(s._sum.total ?? 0),
      })),
    };
  }

  const dir = params.sortOrder ?? "desc";
  const transactions = await prisma.transaction.findMany({
    where,
    orderBy:
      params.sortBy === "amount" ? { amount: dir } : { date: dir },
    take: limit,
    select: {
      id: true,
      date: true,
      amount: true,
      merchant: true,
      category: true,
      description: true,
    },
  });

  const aggregate = await prisma.transaction.aggregate({
    where,
    _sum: { amount: true },
    _count: { id: true },
    _max: { amount: true },
    _min: { amount: true },
  });

  return {
    period: params.period,
    startDate: startDate.toISOString().split("T")[0],
    endDate: endDate.toISOString().split("T")[0],
    totalSpend: formatCurrency(aggregate._sum.amount ?? 0),
    transactionCount: aggregate._count.id,
    largestPurchase: formatCurrency(aggregate._max.amount ?? 0),
    smallestPurchase: formatCurrency(aggregate._min.amount ?? 0),
    transactions: transactions.map((t) => ({
      date: t.date.toISOString().split("T")[0],
      merchant: t.merchant,
      amount: formatCurrency(t.amount),
      category: t.category,
      description: t.description,
    })),
  };
}
