import { prisma } from "@/lib/prisma";
import { formatCurrency } from "@/lib/utils";

interface ChargeRecord {
  amount: number;
  date: Date;
}

function classifyInterval(avgDays: number, maxDeviation: number): { frequency: string; monthlyMultiplier: number } | null {
  if (avgDays >= 25 && avgDays <= 35 && maxDeviation <= 5) return { frequency: "monthly", monthlyMultiplier: 1 };
  if (avgDays >= 6 && avgDays <= 8 && maxDeviation <= 2) return { frequency: "weekly", monthlyMultiplier: 4.33 };
  if (avgDays >= 85 && avgDays <= 95 && maxDeviation <= 7) return { frequency: "quarterly", monthlyMultiplier: 1 / 3 };
  if (avgDays >= 350 && avgDays <= 380) return { frequency: "annual", monthlyMultiplier: 1 / 12 };
  return null;
}

export async function detectSubscriptions(userId: string) {
  const since = new Date();
  since.setMonth(since.getMonth() - 6);

  const transactions = await prisma.transaction.findMany({
    where: { userId, amount: { gt: 0 }, date: { gte: since } },
    orderBy: [{ merchant: "asc" }, { date: "asc" }],
    select: { merchant: true, amount: true, date: true },
  });

  // Group by normalised merchant name
  const byMerchant = new Map<string, { originalName: string; charges: ChargeRecord[] }>();
  for (const tx of transactions) {
    const key = tx.merchant.toLowerCase().trim();
    if (!byMerchant.has(key)) {
      byMerchant.set(key, { originalName: tx.merchant, charges: [] });
    }
    byMerchant.get(key)!.charges.push({ amount: tx.amount, date: tx.date });
  }

  const subscriptions: {
    merchant: string;
    amount: string;
    frequency: string;
    monthlyTotal: string;
    lastCharged: string;
  }[] = [];

  for (const [, { originalName, charges }] of byMerchant) {
    if (charges.length < 2) continue;

    // Amount must be consistent (within 5% or $1)
    const amounts = charges.map((c) => c.amount);
    const avgAmount = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const maxAmountDeviation = Math.max(...amounts.map((a) => Math.abs(a - avgAmount)));
    if (maxAmountDeviation > Math.max(avgAmount * 0.05, 1)) continue;

    // Interval must be regular
    const sortedDates = charges.map((c) => c.date.getTime()).sort((a, b) => a - b);
    const intervals: number[] = [];
    for (let i = 1; i < sortedDates.length; i++) {
      intervals.push((sortedDates[i] - sortedDates[i - 1]) / (1000 * 60 * 60 * 24));
    }
    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const maxIntervalDeviation = Math.max(...intervals.map((d) => Math.abs(d - avgInterval)));

    const classification = classifyInterval(avgInterval, maxIntervalDeviation);
    if (!classification) continue;

    subscriptions.push({
      merchant: originalName,
      amount: formatCurrency(avgAmount),
      frequency: classification.frequency,
      monthlyTotal: formatCurrency(avgAmount * classification.monthlyMultiplier),
      lastCharged: new Date(sortedDates[sortedDates.length - 1]).toISOString().split("T")[0],
    });
  }

  if (subscriptions.length === 0) {
    return {
      found: false,
      message: "No recurring subscriptions detected in the last 6 months.",
    };
  }

  const totalMonthly = subscriptions.reduce((sum, s) => {
    return sum + parseFloat(s.monthlyTotal.replace(/[$,]/g, ""));
  }, 0);

  return {
    found: true,
    count: subscriptions.length,
    subscriptions: subscriptions.sort((a, b) =>
      parseFloat(b.monthlyTotal.replace(/[$,]/g, "")) -
      parseFloat(a.monthlyTotal.replace(/[$,]/g, ""))
    ),
    totalMonthlyRecurring: formatCurrency(totalMonthly),
  };
}
