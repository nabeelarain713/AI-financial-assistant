"use client";

import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, Minus, RefreshCw, AlertCircle } from "lucide-react";
import { cn } from "@/lib/cn";

interface DashboardData {
  summary: {
    currentMonth: { label: string; totalSpend: string; topCategories: { category: string; amount: string }[] };
    vsLastMonth: { change: string; direction: "up" | "down" | "flat" };
    overall: { totalTransactions: number; trackingSince: string };
  };
  monthly: {
    months: { month: string; totalSpend: string; rawTotal: number }[];
    stats: { averageMonthlySpend: string; highestMonth: { month: string; amount: string }; lowestMonth: { month: string; amount: string } };
  } | { found: false; message: string };
  budgets: {
    found?: boolean;
    message?: string;
    budgets?: { category: string; budget: string; spent: string; remaining: string; percentUsed: string; status: string }[];
  };
  recentTx: { id: string; date: string; merchant: string; amount: number; category: string }[];
  txCount: number;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [error, setError] = useState("");

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard");
      if (!res.ok) throw new Error("Failed to load");
      setData(await res.json());
    } catch {
      setError("Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  const loadDemoData = async () => {
    setLoadingDemo(true);
    try {
      const res = await fetch("/api/demo-data", { method: "POST" });
      const body = await res.json();
      if (body.hasData) {
        alert(body.message);
      } else {
        await fetchDashboard();
      }
    } finally {
      setLoadingDemo(false);
    }
  };

  useEffect(() => { fetchDashboard(); }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-slate-400">Loading dashboard…</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex items-center justify-center h-full text-red-400">{error || "Something went wrong"}</div>
    );
  }

  const hasData = data.txCount > 0;
  const dir = data.summary.vsLastMonth.direction;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">Overview</h2>
          <p className="text-slate-400 text-sm mt-0.5">{data.summary.currentMonth.label}</p>
        </div>
        {!hasData && (
          <button
            onClick={loadDemoData}
            disabled={loadingDemo}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
          >
            <RefreshCw size={14} className={loadingDemo ? "animate-spin" : ""} />
            {loadingDemo ? "Loading…" : "Load demo data"}
          </button>
        )}
      </div>

      {!hasData ? (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-8 text-center">
          <AlertCircle className="mx-auto mb-3 text-slate-500" size={36} />
          <p className="text-slate-300 font-medium">No transactions yet</p>
          <p className="text-slate-500 text-sm mt-1">Load demo data above or import a CSV to get started.</p>
        </div>
      ) : (
        <>
          {/* KPI row */}
          <div className="grid grid-cols-3 gap-4">
            <StatCard title="This month" value={data.summary.currentMonth.totalSpend} subtitle="total spend" />
            <StatCard
              title="vs Last month"
              value={data.summary.vsLastMonth.change}
              subtitle="change"
              accent={dir === "up" ? "red" : dir === "down" ? "green" : "neutral"}
              icon={dir === "up" ? <TrendingUp size={18} /> : dir === "down" ? <TrendingDown size={18} /> : <Minus size={18} />}
            />
            <StatCard title="Total transactions" value={String(data.txCount)} subtitle={`since ${data.summary.overall.trackingSince}`} />
          </div>

          {/* Top categories */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">This month by category</h3>
            <div className="space-y-2">
              {data.summary.currentMonth.topCategories.length === 0 ? (
                <p className="text-slate-500 text-sm">No data for current month.</p>
              ) : (
                data.summary.currentMonth.topCategories.map((c) => (
                  <div key={c.category} className="flex items-center justify-between">
                    <span className="text-sm text-slate-300 capitalize">{c.category}</span>
                    <span className="text-sm font-medium text-white">{c.amount}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Monthly trend */}
          {"months" in data.monthly && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">6-month trend</h3>
              <div className="space-y-2">
                {data.monthly.months.slice(-6).map((m) => (
                  <div key={m.month} className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 w-16">{m.month}</span>
                    <div className="flex-1 bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-indigo-500 h-2 rounded-full"
                        style={{
                          width: `${Math.min(
                            (m.rawTotal /
                              Math.max(...data.monthly.months.map((x) => x.rawTotal), 1)) *
                              100,
                            100
                          )}%`,
                        }}
                      />
                    </div>
                    <span className="text-xs text-slate-300 w-20 text-right">{m.totalSpend}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Budget status */}
          {"budgets" in data.budgets && data.budgets.budgets && data.budgets.budgets.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-300 mb-4">Budget status</h3>
              <div className="space-y-3">
                {data.budgets.budgets.map((b) => (
                  <div key={b.category}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-300 capitalize">{b.category}</span>
                      <span className={cn("text-xs", b.status === "OVER_BUDGET" ? "text-red-400" : b.status === "WARNING" ? "text-yellow-400" : "text-slate-400")}>
                        {b.spent} / {b.budget}
                      </span>
                    </div>
                    <div className="bg-slate-800 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={cn("h-1.5 rounded-full transition-all", b.status === "OVER_BUDGET" ? "bg-red-500" : b.status === "WARNING" ? "bg-yellow-500" : "bg-emerald-500")}
                        style={{ width: b.percentUsed }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent transactions */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">Recent transactions</h3>
            <div className="space-y-2">
              {data.recentTx.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between py-1.5 border-b border-slate-800 last:border-0">
                  <div>
                    <p className="text-sm text-white">{tx.merchant}</p>
                    <p className="text-xs text-slate-500 capitalize">{tx.category} · {new Date(tx.date).toLocaleDateString()}</p>
                  </div>
                  <span className="text-sm font-medium text-white">${tx.amount.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  title, value, subtitle, accent = "neutral", icon,
}: {
  title: string; value: string; subtitle: string; accent?: "red" | "green" | "neutral"; icon?: React.ReactNode;
}) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
      <p className="text-xs text-slate-500 font-medium uppercase tracking-wide">{title}</p>
      <div className={cn(
        "text-2xl font-bold mt-1 flex items-center gap-2",
        accent === "red" ? "text-red-400" : accent === "green" ? "text-emerald-400" : "text-white"
      )}>
        {icon}
        {value}
      </div>
      <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
    </div>
  );
}
