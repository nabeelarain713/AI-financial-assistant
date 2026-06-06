import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrCreateUser } from "@/lib/db";
import { hashTransaction } from "@/lib/utils";
import { recomputeMonthlySummaries } from "@/lib/tools/transactions";

const VALID_CATEGORIES = new Set([
  "groceries", "restaurants", "utilities", "entertainment",
  "transport", "subscriptions", "health", "shopping", "income", "other",
]);

function guessCategory(merchant: string, description: string): string {
  const text = `${merchant} ${description}`.toLowerCase();
  if (/netflix|spotify|disney|hulu|amazon prime|apple|icloud|gym|membership|subscription/.test(text)) return "subscriptions";
  if (/grocery|whole foods|trader joe|costco|safeway|kroger|aldi|market/.test(text)) return "groceries";
  if (/restaurant|starbucks|mcdonald|chipotle|pizza|sushi|cafe|diner|doordash|uber eats|grubhub/.test(text)) return "restaurants";
  if (/uber|lyft|gas|shell|chevron|parking|metro|transit|airline|flight/.test(text)) return "transport";
  if (/cvs|walgreens|pharmacy|doctor|dental|medical|health/.test(text)) return "health";
  if (/electric|water|internet|att|verizon|comcast|utility|pg&e/.test(text)) return "utilities";
  if (/amazon|target|walmart|best buy|zara|h&m|shopping/.test(text)) return "shopping";
  if (/theater|cinema|amc|steam|playstation|xbox|concert|spotify|entertainment/.test(text)) return "entertainment";
  if (/payroll|salary|direct deposit|income|deposit/.test(text)) return "income";
  return "other";
}

function parseDate(raw: string): Date | null {
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

export async function POST(req: Request) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? "";
  await getOrCreateUser(userId, email);

  const body = await req.json();
  const { rows } = body as { rows: Record<string, string>[] };

  if (!Array.isArray(rows) || rows.length === 0) {
    return NextResponse.json({ error: "No rows provided" }, { status: 400 });
  }

  let imported = 0;
  let skipped = 0;
  let duplicates = 0;
  const errors: string[] = [];

  for (const [i, row] of rows.entries()) {
    try {
      // Flexible column name matching
      const merchant =
        (row.merchant || row.Merchant || row.description || row.Description || row.name || "").trim();
      const amountRaw = row.amount || row.Amount || row.debit || row.Debit || "";
      const dateRaw = row.date || row.Date || row.transaction_date || row.TransactionDate || "";
      const categoryRaw = (
        row.category || row.Category || row.type || row.Type || ""
      ).toLowerCase().trim();

      if (!merchant || !amountRaw || !dateRaw) {
        skipped++;
        continue;
      }

      const amount = parseFloat(String(amountRaw).replace(/[$,\s]/g, ""));
      if (isNaN(amount) || amount === 0) {
        skipped++;
        continue;
      }

      const date = parseDate(dateRaw);
      if (!date) {
        errors.push(`Row ${i + 1}: invalid date "${dateRaw}"`);
        skipped++;
        continue;
      }

      const category = VALID_CATEGORIES.has(categoryRaw)
        ? categoryRaw
        : guessCategory(merchant, row.description || "");

      const hash = hashTransaction(date.toISOString().split("T")[0], Math.abs(amount), merchant);

      const exists = await prisma.transaction.findFirst({ where: { userId, hash } });
      if (exists) {
        duplicates++;
        continue;
      }

      await prisma.transaction.create({
        data: {
          userId,
          date,
          amount: Math.abs(amount), // store as positive
          merchant,
          category,
          description: row.notes || row.Notes || row.memo || undefined,
          source: "csv",
          hash,
        },
      });
      imported++;
    } catch (err) {
      errors.push(`Row ${i + 1}: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  }

  // Recompute summaries after import
  if (imported > 0) {
    await recomputeMonthlySummaries(userId);
  }

  return NextResponse.json({
    imported,
    skipped,
    duplicates,
    errors: errors.slice(0, 10),
    message: `Imported ${imported} transactions. ${duplicates} duplicates skipped. ${skipped} rows invalid.`,
  });
}
