import { prisma } from "@/lib/prisma";
import { formatCurrency } from "@/lib/utils";

export async function getMonthlySummaries(userId: string, months: number = 6, category?: string) {
  const since = new Date();
  since.setMonth(since.getMonth() - months);

  const summaries = await prisma.monthlySummary.findMany({
    where: {
      userId,
      ...(category ? { category } : {}),
      OR: [
        { year: { gt: since.getFullYear() } },
        { year: since.getFullYear(), month: { gte: since.getMonth() + 1 } },
      ],
    },
    orderBy: [{ year: "asc" }, { month: "asc" }],
  });

  if (summaries.length === 0) {
    return { found: false, message: "No summary data available." };
  }

  // Roll up by month
  const byMonth = new Map<string, { year: number; month: number; total: number; byCategory: Record<string, number> }>();
  for (const s of summaries) {
    const key = `${s.year}-${String(s.month).padStart(2, "0")}`;
    if (!byMonth.has(key)) {
      byMonth.set(key, { year: s.year, month: s.month, total: 0, byCategory: {} });
    }
    const entry = byMonth.get(key)!;
    entry.total += s.total;
    entry.byCategory[s.category] = (entry.byCategory[s.category] ?? 0) + s.total;
  }

  const monthlyData = Array.from(byMonth.values()).map((m) => ({
    month: `${m.year}-${String(m.month).padStart(2, "0")}`,
    totalSpend: formatCurrency(m.total),
    rawTotal: m.total,
    topCategories: Object.entries(m.byCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([cat, total]) => ({ category: cat, amount: formatCurrency(total) })),
  }));

  const totals = monthlyData.map((m) => m.rawTotal);
  const avgMonthly = totals.reduce((a, b) => a + b, 0) / totals.length;
  const maxMonth = monthlyData.reduce((a, b) => (b.rawTotal > a.rawTotal ? b : a));
  const minMonth = monthlyData.reduce((a, b) => (b.rawTotal < a.rawTotal ? b : a));

  return {
    months: monthlyData,
    stats: {
      averageMonthlySpend: formatCurrency(avgMonthly),
      highestMonth: { month: maxMonth.month, amount: maxMonth.totalSpend },
      lowestMonth: { month: minMonth.month, amount: minMonth.totalSpend },
    },
  };
}

export async function getFinancialSummary(userId: string) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  // Current month
  const currentMonthSummaries = await prisma.monthlySummary.findMany({
    where: { userId, year: currentYear, month: currentMonth },
    orderBy: { total: "desc" },
  });

  // Last month for comparison
  const lastMonthDate = new Date(now);
  lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
  const lastMonthSummaries = await prisma.monthlySummary.findMany({
    where: { userId, year: lastMonthDate.getFullYear(), month: lastMonthDate.getMonth() + 1 },
  });

  const currentTotal = currentMonthSummaries.reduce((s, m) => s + m.total, 0);
  const lastTotal = lastMonthSummaries.reduce((s, m) => s + m.total, 0);
  const change = lastTotal > 0 ? ((currentTotal - lastTotal) / lastTotal) * 100 : 0;

  // Total transactions
  const txCount = await prisma.transaction.count({ where: { userId } });
  const firstTx = await prisma.transaction.findFirst({
    where: { userId },
    orderBy: { date: "asc" },
  });

  return {
    currentMonth: {
      label: `${currentYear}-${String(currentMonth).padStart(2, "0")}`,
      totalSpend: formatCurrency(currentTotal),
      topCategories: currentMonthSummaries.slice(0, 5).map((s) => ({
        category: s.category,
        amount: formatCurrency(s.total),
      })),
    },
    vsLastMonth: {
      change: `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`,
      direction: change > 5 ? "up" : change < -5 ? "down" : "flat",
    },
    overall: {
      totalTransactions: txCount,
      trackingSince: firstTx?.date.toISOString().split("T")[0] ?? "unknown",
    },
  };
}
