import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getOrCreateUser } from "@/lib/db";
import { getFinancialSummary, getMonthlySummaries } from "@/lib/tools/summary";
import { checkBudget } from "@/lib/tools/budget";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? "";
  await getOrCreateUser(userId, email);

  const [summary, monthly, budgets, recentTx, txCount] = await Promise.all([
    getFinancialSummary(userId),
    getMonthlySummaries(userId, 6),
    checkBudget(userId),
    prisma.transaction.findMany({
      where: { userId },
      orderBy: { date: "desc" },
      take: 8,
    }),
    prisma.transaction.count({ where: { userId } }),
  ]);

  return NextResponse.json({ summary, monthly, budgets, recentTx, txCount });
}
