import { prisma } from "@/lib/prisma";
import { formatCurrency, getCurrentYearMonth } from "@/lib/utils";

export async function checkBudget(userId: string, category?: string) {
  const { year, month } = getCurrentYearMonth();

  const budgets = await prisma.budget.findMany({
    where: { userId, ...(category ? { category } : {}) },
  });

  if (budgets.length === 0) {
    return {
      found: false,
      message: category
        ? `No budget set for ${category}. You can ask me to set one.`
        : "No budgets set yet. You can ask me to set a monthly budget for any spending category.",
    };
  }

  // Get current month spending for each budgeted category
  const categories = budgets.map((b) => b.category);
  const summaries = await prisma.monthlySummary.findMany({
    where: { userId, year, month, category: { in: categories } },
  });

  const results = budgets.map((budget) => {
    const summary = summaries.find((s) => s.category === budget.category);
    const spent = summary?.total ?? 0;
    const remaining = budget.limitAmt - spent;
    const pct = (spent / budget.limitAmt) * 100;

    return {
      category: budget.category,
      budget: formatCurrency(budget.limitAmt),
      spent: formatCurrency(spent),
      remaining: formatCurrency(Math.max(remaining, 0)),
      percentUsed: `${Math.min(pct, 100).toFixed(0)}%`,
      status:
        pct >= 100
          ? "OVER_BUDGET"
          : pct >= 85
          ? "WARNING"
          : pct >= 60
          ? "ON_TRACK"
          : "WELL_UNDER",
    };
  });

  return {
    month: `${year}-${String(month).padStart(2, "0")}`,
    budgets: results,
    overBudget: results.filter((r) => r.status === "OVER_BUDGET").map((r) => r.category),
    warnings: results.filter((r) => r.status === "WARNING").map((r) => r.category),
  };
}

export async function setBudget(userId: string, category: string, limitAmt: number) {
  const budget = await prisma.budget.upsert({
    where: { userId_category: { userId, category } },
    create: { userId, category, limitAmt },
    update: { limitAmt },
  });

  return {
    success: true,
    message: `Budget set: ${formatCurrency(limitAmt)}/month for ${category}.`,
    budget: { category: budget.category, limit: formatCurrency(budget.limitAmt) },
  };
}
