import crypto from "crypto";

export type Period =
  | "today"
  | "this_week"
  | "this_month"
  | "last_month"
  | "last_3_months"
  | "last_6_months"
  | "this_year"
  | "last_year"
  | "all_time";

export function getPeriodDates(period: Period): { startDate: Date; endDate: Date } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  switch (period) {
    case "today":
      return { startDate: startOfDay(now), endDate: endOfDay(now) };
    case "this_week": {
      const dow = now.getDay();
      const start = new Date(now);
      start.setDate(now.getDate() - dow);
      return { startDate: startOfDay(start), endDate: endOfDay(now) };
    }
    case "this_month":
      return { startDate: new Date(y, m, 1), endDate: new Date(y, m + 1, 0, 23, 59, 59) };
    case "last_month":
      return { startDate: new Date(y, m - 1, 1), endDate: new Date(y, m, 0, 23, 59, 59) };
    case "last_3_months":
      return { startDate: new Date(y, m - 3, 1), endDate: new Date(y, m + 1, 0, 23, 59, 59) };
    case "last_6_months":
      return { startDate: new Date(y, m - 6, 1), endDate: new Date(y, m + 1, 0, 23, 59, 59) };
    case "this_year":
      return { startDate: new Date(y, 0, 1), endDate: new Date(y, 11, 31, 23, 59, 59) };
    case "last_year":
      return { startDate: new Date(y - 1, 0, 1), endDate: new Date(y - 1, 11, 31, 23, 59, 59) };
    case "all_time":
    default:
      return { startDate: new Date(0), endDate: new Date(9999, 0, 1) };
  }
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0);
}
function endOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
}

export function hashTransaction(date: string, amount: number, merchant: string): string {
  return crypto
    .createHash("sha256")
    .update(`${date}|${amount.toFixed(2)}|${merchant.toLowerCase().trim()}`)
    .digest("hex")
    .slice(0, 20);
}

export function average(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function stddev(nums: number[]): number {
  if (nums.length < 2) return 0;
  const avg = average(nums);
  const variance = nums.reduce((sum, n) => sum + Math.pow(n - avg, 2), 0) / nums.length;
  return Math.sqrt(variance);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

export function getCurrentYearMonth() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}
