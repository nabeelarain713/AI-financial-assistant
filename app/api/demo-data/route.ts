import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrCreateUser } from "@/lib/db";
import { hashTransaction } from "@/lib/utils";
import { recomputeMonthlySummaries } from "@/lib/tools/transactions";
import { generateDemoTransactions } from "@/scripts/demo-data";

export async function POST() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? "";
  await getOrCreateUser(userId, email);

  const existing = await prisma.transaction.count({ where: { userId } });
  if (existing > 0) {
    return NextResponse.json({ message: "You already have transaction data. Clear it first to reload demo data.", hasData: true });
  }

  const transactions = generateDemoTransactions();
  let imported = 0;

  for (const tx of transactions) {
    const hash = hashTransaction(tx.date, tx.amount, tx.merchant);
    await prisma.transaction.create({
      data: { userId, hash, source: "demo", ...tx, date: new Date(tx.date) },
    });
    imported++;
  }

  await recomputeMonthlySummaries(userId);

  return NextResponse.json({ imported, message: `Loaded ${imported} demo transactions.` });
}
