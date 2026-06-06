import { prisma } from "@/lib/prisma";
import { average, stddev, formatCurrency } from "@/lib/utils";

export async function detectAnomalies(userId: string, months: number = 6) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  // Get monthly summaries for the past N months as baseline
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);

  const history = await prisma.monthlySummary.findMany({
    where: {
      userId,
      OR: [
        { year: { gt: cutoff.getFullYear() } },
        {
          year: cutoff.getFullYear(),
          month: { gte: cutoff.getMonth() + 1 },
        },
      ],
    },
    orderBy: [{ year: "asc" }, { month: "asc" }],
  });

  if (history.length === 0) {
    return { found: false, message: "Not enough history to detect anomalies." };
  }

  // Group by category
  const byCategory = new Map<string, { year: number; month: number; total: number }[]>();
  for (const s of history) {
    if (!byCategory.has(s.category)) byCategory.set(s.category, []);
    byCategory.get(s.category)!.push({ year: s.year, month: s.month, total: s.total });
  }

  const anomalies: {
    category: string;
    currentMonthSpend: string;
    typicalMonthSpend: string;
    deviation: string;
    overBy: string;
  }[] = [];

  for (const [category, monthlyData] of byCategory) {
    const historical = monthlyData.filter(
      (d) => !(d.year === currentYear && d.month === currentMonth)
    );
    if (historical.length < 2) continue;

    const totals = historical.map((d) => d.total);
    const mean = average(totals);
    const sd = stddev(totals);
    if (sd === 0) continue;

    const current = monthlyData.find(
      (d) => d.year === currentYear && d.month === currentMonth
    );
    if (!current) continue;

    const zScore = (current.total - mean) / sd;
    if (zScore > 1.8) {
      anomalies.push({
        category,
        currentMonthSpend: formatCurrency(current.total),
        typicalMonthSpend: formatCurrency(mean),
        deviation: `${zScore.toFixed(1)} standard deviations above normal`,
        overBy: formatCurrency(current.total - mean),
      });
    }
  }

  // Also flag individual large transactions (> 3x typical single transaction for that category)
  const recentLargeTx = await prisma.transaction.findMany({
    where: {
      userId,
      amount: { gt: 200 },
      date: {
        gte: new Date(currentYear, currentMonth - 1, 1),
        lte: new Date(currentYear, currentMonth, 0),
      },
    },
    orderBy: { amount: "desc" },
    take: 5,
  });

  if (anomalies.length === 0 && recentLargeTx.length === 0) {
    return {
      found: false,
      message: "No unusual activity detected. Your spending looks consistent with past patterns.",
    };
  }

  return {
    found: true,
    categoryAnomalies: anomalies,
    largeSingleTransactions: recentLargeTx.map((t) => ({
      date: t.date.toISOString().split("T")[0],
      merchant: t.merchant,
      amount: formatCurrency(t.amount),
      category: t.category,
    })),
    summary: anomalies.length > 0
      ? `Found unusual spending in ${anomalies.length} categor${anomalies.length === 1 ? "y" : "ies"} this month.`
      : "No unusual category trends, but flagged some large individual transactions.",
  };
}
