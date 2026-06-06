"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Search, Trash2, ChevronLeft, ChevronRight, X, Calendar } from "lucide-react";
import { cn } from "@/lib/cn";

const CATEGORIES = [
  "all", "groceries", "restaurants", "utilities", "entertainment",
  "transport", "subscriptions", "health", "shopping", "income", "other",
];

const LIMIT = 50;

type Preset = "this_month" | "last_month" | "last_3_months" | "last_6_months" | "this_year" | "custom";

interface DateRange { from: string; to: string }

const PRESETS: { label: string; value: Preset }[] = [
  { label: "This month",    value: "this_month"    },
  { label: "Last month",    value: "last_month"    },
  { label: "Last 3 months", value: "last_3_months" },
  { label: "Last 6 months", value: "last_6_months" },
  { label: "This year",     value: "this_year"     },
  { label: "Custom",        value: "custom"        },
];

function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function presetToRange(preset: Preset): DateRange | null {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  switch (preset) {
    case "this_month":
      return { from: localDateStr(new Date(y, m, 1)),     to: localDateStr(new Date(y, m + 1, 0)) };
    case "last_month":
      return { from: localDateStr(new Date(y, m - 1, 1)), to: localDateStr(new Date(y, m, 0)) };
    case "last_3_months":
      return { from: localDateStr(new Date(y, m - 2, 1)), to: localDateStr(new Date(y, m + 1, 0)) };
    case "last_6_months":
      return { from: localDateStr(new Date(y, m - 5, 1)), to: localDateStr(new Date(y, m + 1, 0)) };
    case "this_year":
      return { from: localDateStr(new Date(y, 0, 1)),     to: localDateStr(new Date(y, 11, 31)) };
    default:
      return null;
  }
}

interface Transaction {
  id: string;
  date: string;
  merchant: string;
  amount: number;
  category: string;
  description?: string;
  source: string;
}

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [category, setCategory] = useState("all");
  const [preset, setPreset] = useState<Preset>("this_month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);

    const range = preset === "custom"
      ? (customFrom || customTo ? { from: customFrom, to: customTo } : null)
      : presetToRange(preset);

    const params = new URLSearchParams({
      limit: String(LIMIT),
      offset: String(page * LIMIT),
      ...(category !== "all" ? { category } : {}),
      ...(search ? { search } : {}),
      ...(range?.from ? { from: range.from } : {}),
      ...(range?.to   ? { to: range.to }     : {}),
    });

    const res = await fetch(`/api/transactions?${params}`);
    const data = await res.json();
    setTransactions(data.transactions ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [page, category, search, preset, customFrom, customTo]);

  useEffect(() => { fetchTransactions(); }, [fetchTransactions]);

  useEffect(() => { setPage(0); }, [category, search, preset, customFrom, customTo]);

  const handleSearchInput = (value: string) => {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearch(value), 350);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this transaction?")) return;
    setDeleting(id);
    await fetch(`/api/transactions?id=${id}`, { method: "DELETE" });
    setDeleting(null);
    fetchTransactions();
  };

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-white">Transactions</h2>
        <p className="text-slate-400 text-sm mt-0.5">{total} result{total !== 1 ? "s" : ""}</p>
      </div>

      {/* ── Filters ── */}
      <div className="space-y-3">

        {/* Row 1: search + category */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={searchInput}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Search merchant…"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-8 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => { setSearchInput(""); setSearch(""); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 capitalize"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c} className="capitalize">{c === "all" ? "All categories" : c}</option>
            ))}
          </select>
        </div>

        {/* Row 2: date preset pills */}
        <div className="flex flex-wrap gap-2 items-center">
          <Calendar size={14} className="text-slate-500" />
          {PRESETS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPreset(p.value)}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-medium transition-colors",
                preset === p.value
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Custom date range — shown only when "Custom" is selected */}
        {preset === "custom" && (
          <div className="flex items-center gap-3">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 [color-scheme:dark]"
            />
            <span className="text-slate-500 text-sm">to</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 [color-scheme:dark]"
            />
            {(customFrom || customTo) && (
              <button
                onClick={() => { setCustomFrom(""); setCustomTo(""); }}
                className="text-slate-500 hover:text-white transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Table ── */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-400 text-sm">Loading…</div>
        ) : transactions.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">No transactions found.</div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-500 uppercase tracking-wide">
                <th className="text-left px-4 py-3">Date</th>
                <th className="text-left px-4 py-3">Merchant</th>
                <th className="text-left px-4 py-3">Category</th>
                <th className="text-right px-4 py-3">Amount</th>
                <th className="text-right px-4 py-3">Source</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id} className="border-b border-slate-800 last:border-0 hover:bg-slate-800/40 transition-colors">
                  <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                    {new Date(tx.date).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-white font-medium max-w-[200px] truncate">
                    {tx.merchant}
                    {tx.description && (
                      <span className="text-slate-500 font-normal ml-2 text-xs">{tx.description}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium capitalize", categoryColor(tx.category))}>
                      {tx.category}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-white font-medium">
                    ${tx.amount.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-500 text-xs capitalize">
                    {tx.source}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleDelete(tx.id)}
                      disabled={deleting === tx.id}
                      className="text-slate-600 hover:text-red-400 transition-colors disabled:opacity-40"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Pagination ── */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <span>
            {page * LIMIT + 1}–{Math.min((page + 1) * LIMIT, total)} of {total}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function categoryColor(cat: string): string {
  const map: Record<string, string> = {
    groceries:     "bg-green-900/50 text-green-400",
    restaurants:   "bg-orange-900/50 text-orange-400",
    utilities:     "bg-blue-900/50 text-blue-400",
    entertainment: "bg-purple-900/50 text-purple-400",
    transport:     "bg-yellow-900/50 text-yellow-400",
    subscriptions: "bg-pink-900/50 text-pink-400",
    health:        "bg-red-900/50 text-red-400",
    shopping:      "bg-indigo-900/50 text-indigo-400",
    income:        "bg-emerald-900/50 text-emerald-400",
    other:         "bg-slate-700/50 text-slate-400",
  };
  return map[cat] ?? "bg-slate-700/50 text-slate-400";
}
