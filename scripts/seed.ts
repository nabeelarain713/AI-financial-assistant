/**
 * Seed script — populates the DB with demo transactions for a test user.
 * Usage: npx tsx scripts/seed.ts [USER_ID]
 *
 * If no USER_ID is passed, prints instructions. After signing up via the app,
 * find your Clerk user ID in the Clerk dashboard (Users tab).
 */
import { PrismaClient } from "@prisma/client";
import { generateDemoTransactions } from "./demo-data";

const prisma = new PrismaClient();

async function main() {
  const userId = process.argv[2];

  if (!userId) {
    console.log("\n  Usage: npx tsx scripts/seed.ts <YOUR_CLERK_USER_ID>");
    console.log("\n  Find your user ID in the Clerk dashboard → Users → click your user.");
    console.log("  Alternatively, use the 'Load demo data' button in the app after signing in.\n");
    process.exit(1);
  }

  // Ensure user exists
  await prisma.user.upsert({
    where: { id: userId },
    create: { id: userId, email: "demo@example.com" },
    update: {},
  });

  const existing = await prisma.transaction.count({ where: { userId } });
  if (existing > 0) {
    console.log(`User ${userId} already has ${existing} transactions. Skipping seed.`);
    console.log("Delete existing transactions via Prisma Studio (npm run db:studio) to re-seed.");
    process.exit(0);
  }

  console.log("Generating demo transactions…");
  const transactions = generateDemoTransactions();
  console.log(`  Generated ${transactions.length} transactions`);

  let imported = 0;
  for (const tx of transactions) {
    await prisma.transaction.create({
      data: {
        userId,
        date: new Date(tx.date),
        amount: tx.amount,
        merchant: tx.merchant,
        category: tx.category,
        description: tx.description,
        source: "demo",
      },
    });
    imported++;
  }

  // Recompute monthly summaries
  const groups = new Map<string, { year: number; month: number; category: string; total: number; count: number }>();
  const allTx = await prisma.transaction.findMany({ where: { userId } });
  for (const tx of allTx) {
    const year = tx.date.getFullYear();
    const month = tx.date.getMonth() + 1;
    const key = `${year}-${month}-${tx.category}`;
    if (!groups.has(key)) groups.set(key, { year, month, category: tx.category, total: 0, count: 0 });
    const g = groups.get(key)!;
    g.total += tx.amount;
    g.count++;
  }
  await prisma.monthlySummary.deleteMany({ where: { userId } });
  await prisma.monthlySummary.createMany({
    data: Array.from(groups.values()).map((g) => ({ userId, ...g, total: Math.round(g.total * 100) / 100 })),
  });

  console.log(`\n  ✓ Seeded ${imported} transactions + monthly summaries`);
  console.log(`  ✓ User: ${userId}\n`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
