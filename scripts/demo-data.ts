// Generates ~600 realistic transactions across 12 months
// Used both by the /api/demo-data route and the seed script

export interface RawTransaction {
  date: string;         // YYYY-MM-DD
  merchant: string;
  amount: number;
  category: string;
  description?: string;
}

function dateStr(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function jitter(base: number, pct = 0.1): number {
  return Math.round((base * (1 + (Math.random() - 0.5) * 2 * pct)) * 100) / 100;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function generateDemoTransactions(): RawTransaction[] {
  const transactions: RawTransaction[] = [];
  const now = new Date();
  const endYear = now.getFullYear();
  const endMonth = now.getMonth() + 1; // current month

  // Build 13 months back from now
  const months: { year: number; month: number }[] = [];
  for (let i = 12; i >= 0; i--) {
    const d = new Date(endYear, endMonth - 1 - i, 1);
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }

  for (const { year, month } of months) {
    const days = daysInMonth(year, month);
    const isCurrentMonth = year === endYear && month === endMonth;

    // ── Recurring subscriptions (always same day) ──────────────────────────
    transactions.push({ date: dateStr(year, month, 1),  merchant: "Netflix",       amount: 15.99, category: "subscriptions" });
    transactions.push({ date: dateStr(year, month, 1),  merchant: "LA Fitness",    amount: 29.99, category: "subscriptions" });
    transactions.push({ date: dateStr(year, month, 5),  merchant: "Spotify",       amount: 9.99,  category: "subscriptions" });
    transactions.push({ date: dateStr(year, month, 8),  merchant: "Disney+",       amount: 13.99, category: "subscriptions" });
    transactions.push({ date: dateStr(year, month, 15), merchant: "Amazon Prime",  amount: 14.99, category: "subscriptions" });
    transactions.push({ date: dateStr(year, month, 20), merchant: "Apple iCloud",  amount: 2.99,  category: "subscriptions" });

    // ── Utilities (monthly, slight variation) ─────────────────────────────
    transactions.push({ date: dateStr(year, month, 3),  merchant: "Con Edison",    amount: jitter(month >= 6 && month <= 9 ? 145 : 90, 0.12), category: "utilities", description: "Electricity bill" });
    transactions.push({ date: dateStr(year, month, 7),  merchant: "Comcast Xfinity", amount: 79.99, category: "utilities", description: "Internet" });
    transactions.push({ date: dateStr(year, month, 10), merchant: "Verizon Wireless", amount: 65.00, category: "utilities", description: "Phone plan" });
    transactions.push({ date: dateStr(year, month, 12), merchant: "NYC Water",     amount: jitter(38, 0.08), category: "utilities" });

    // ── Groceries (2-3 trips per week) ────────────────────────────────────
    const groceryMerchants = ["Whole Foods Market", "Trader Joe's", "Costco Wholesale", "Safeway", "Aldi"];
    const groceryDays = Array.from({ length: 10 }, () => Math.floor(Math.random() * days) + 1)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .slice(0, isCurrentMonth ? 5 : 10)
      .sort((a, b) => a - b);
    for (const day of groceryDays) {
      transactions.push({ date: dateStr(year, month, day), merchant: pick(groceryMerchants), amount: jitter(75, 0.35), category: "groceries" });
    }

    // ── Restaurants / food delivery ───────────────────────────────────────
    const restaurantMerchants = ["Chipotle Mexican Grill", "Starbucks", "Olive Garden", "Sweetgreen", "Shake Shack", "Five Guys"];
    const deliveryMerchants = ["DoorDash", "Uber Eats", "Grubhub"];
    const starbucksDays = Array.from({ length: isCurrentMonth ? 5 : 12 }, (_, i) => (i * 2 + Math.floor(Math.random() * 2) + 1) % days + 1);
    for (const day of starbucksDays) {
      transactions.push({ date: dateStr(year, month, Math.min(day, days)), merchant: "Starbucks", amount: jitter(6.5, 0.15), category: "restaurants" });
    }
    for (let i = 0; i < (isCurrentMonth ? 3 : 7); i++) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(restaurantMerchants), amount: jitter(28, 0.40), category: "restaurants" });
    }
    for (let i = 0; i < (isCurrentMonth ? 2 : 5); i++) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(deliveryMerchants), amount: jitter(38, 0.30), category: "restaurants" });
    }

    // ── Transport ─────────────────────────────────────────────────────────
    for (let i = 0; i < (isCurrentMonth ? 4 : 9); i++) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(["Uber", "Lyft"]), amount: jitter(18, 0.50), category: "transport" });
    }
    for (let i = 0; i < 2; i++) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(["Shell Gas Station", "Chevron", "BP"]), amount: jitter(58, 0.15), category: "transport" });
    }
    transactions.push({ date: dateStr(year, month, Math.min(10, days)), merchant: "MTA Metro Card", amount: 33.00, category: "transport" });

    // ── Shopping ──────────────────────────────────────────────────────────
    for (let i = 0; i < (isCurrentMonth ? 2 : 5); i++) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(["Amazon", "Amazon", "Amazon", "Target", "Walmart"]), amount: jitter(42, 0.60), category: "shopping" });
    }
    if (Math.random() > 0.55) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(["Zara", "H&M", "Uniqlo", "Gap", "Nike"]), amount: jitter(85, 0.45), category: "shopping" });
    }

    // ── Health ────────────────────────────────────────────────────────────
    if (Math.random() > 0.5) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(["CVS Pharmacy", "Walgreens", "Duane Reade"]), amount: jitter(32, 0.50), category: "health" });
    }
    if (Math.random() > 0.75) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(["Dr. Sarah Kim MD", "CityMD Urgent Care", "Dental Care Plus"]), amount: jitter(180, 0.30), category: "health", description: "Medical visit" });
    }

    // ── Entertainment ─────────────────────────────────────────────────────
    if (Math.random() > 0.6) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: "AMC Theatres", amount: jitter(17, 0.20), category: "entertainment" });
    }
    if (Math.random() > 0.7) {
      const day = Math.floor(Math.random() * days) + 1;
      transactions.push({ date: dateStr(year, month, day), merchant: pick(["Steam", "PlayStation Store", "Xbox Game Pass"]), amount: jitter(22, 0.60), category: "entertainment" });
    }

    // ── Anomalies: inject one unusually large purchase per quarter ─────────
    if ((month === 3 || month === 7 || month === 11) && !isCurrentMonth) {
      transactions.push({ date: dateStr(year, month, 15), merchant: pick(["Best Buy", "Apple Store", "Airbnb"]), amount: jitter(450, 0.30), category: "shopping", description: "Large one-off purchase" });
    }

    // ── Current month anomaly: spike in dining ────────────────────────────
    if (isCurrentMonth) {
      for (let i = 0; i < 6; i++) {
        transactions.push({ date: dateStr(year, month, Math.min(i * 3 + 1, days)), merchant: pick(["Nobu Restaurant", "Le Bernardin", "Daniel NYC", "Per Se"]), amount: jitter(160, 0.25), category: "restaurants", description: "Dining out" });
      }
    }
  }

  // Deduplicate by (date, merchant, amount) to be safe
  const seen = new Set<string>();
  return transactions.filter((t) => {
    const key = `${t.date}-${t.merchant}-${t.amount}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Sample CSV for manual download/testing
export const SAMPLE_CSV = `date,merchant,amount,category,description
2026-05-01,Netflix,15.99,subscriptions,Monthly streaming
2026-05-03,Whole Foods Market,87.42,groceries,Weekly grocery run
2026-05-04,Starbucks,6.75,restaurants,Morning coffee
2026-05-05,Spotify,9.99,subscriptions,Music streaming
2026-05-06,Uber,14.50,transport,Ride to work
2026-05-07,Chipotle Mexican Grill,12.80,restaurants,Lunch
2026-05-08,Con Edison,98.50,utilities,Electricity
2026-05-09,Amazon,34.99,shopping,Household items
2026-05-10,Trader Joe's,62.15,groceries,Groceries
2026-05-11,Shell Gas Station,55.20,transport,Gas
2026-05-12,CVS Pharmacy,23.45,health,Medicine
2026-05-13,DoorDash,41.30,restaurants,Dinner delivery
2026-05-14,AMC Theatres,16.50,entertainment,Movie night
2026-05-15,Amazon Prime,14.99,subscriptions,Prime membership
2026-05-16,Whole Foods Market,91.20,groceries,Weekly groceries
2026-05-17,Starbucks,7.25,restaurants,Coffee
2026-05-18,Lyft,22.00,transport,Airport ride
2026-05-19,H&M,78.90,shopping,Clothes
2026-05-20,Apple iCloud,2.99,subscriptions,Cloud storage
2026-05-21,Safeway,54.30,groceries,Groceries
2026-05-22,Uber Eats,38.75,restaurants,Pizza delivery
2026-05-23,LA Fitness,29.99,subscriptions,Gym membership
2026-05-24,Target,67.40,shopping,Home supplies
2026-05-25,Starbucks,6.50,restaurants,Afternoon coffee
2026-05-26,Walgreens,18.99,health,Vitamins
2026-05-27,Trader Joe's,48.60,groceries,Groceries
2026-05-28,Comcast Xfinity,79.99,utilities,Internet bill
2026-05-29,Uber,16.30,transport,Ride
2026-05-30,Steam,19.99,entertainment,Video game
`;
