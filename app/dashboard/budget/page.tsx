"use client";

import { useState, useEffect } from "react";
import { PlusCircle, Trash2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/cn";

const CATEGORIES = ["groceries", "restaurants", "utilities", "entertainment", "transport", "subscriptions", "health", "shopping", "other"];

interface BudgetItem {
  category: string;
  budget: string;
  spent: string;
  remaining: string;
  percentUsed: string;
  status: string;
}

export default function BudgetPage() {
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCategory, setNewCategory] = useState("groceries");
  const [newLimit, setNewLimit] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchBudgets = async () => {
    const res = await fetch("/api/budget");
    const data = await res.json();
    setBudgets(data.budgets ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchBudgets(); }, []);

  const addBudget = async () => {
    if (!newLimit || parseFloat(newLimit) <= 0) return;
    setSaving(true);
    await fetch("/api/budget", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: newCategory, limitAmt: parseFloat(newLimit) }),
    });
    setNewLimit("");
    await fetchBudgets();
    setSaving(false);
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Budgets</h2>
        <p className="text-slate-400 text-sm mt-1">Set monthly spending limits per category. You can also ask the assistant to set budgets for you.</p>
      </div>

      {/* Add budget */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-end gap-3">
        <div className="flex-1">
          <label className="text-xs text-slate-400 block mb-1">Category</label>
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c} className="capitalize">{c}</option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <label className="text-xs text-slate-400 block mb-1">Monthly limit ($)</label>
          <input
            type="number"
            value={newLimit}
            onChange={(e) => setNewLimit(e.target.value)}
            placeholder="e.g. 400"
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          />
        </div>
        <button
          onClick={addBudget}
          disabled={saving || !newLimit}
          className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm px-4 py-2 rounded-lg transition-colors"
        >
          <PlusCircle size={14} />
          {saving ? "Saving…" : "Set"}
        </button>
      </div>

      {loading ? (
        <p className="text-slate-500 text-sm">Loading budgets…</p>
      ) : budgets.length === 0 ? (
        <div className="text-center py-10 text-slate-500">
          <p>No budgets set yet. Add one above or ask the assistant.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {budgets.map((b) => (
            <div key={b.category} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white capitalize">{b.category}</span>
                  {b.status === "OVER_BUDGET" && <AlertTriangle size={14} className="text-red-400" />}
                  {b.status === "WARNING" && <AlertTriangle size={14} className="text-yellow-400" />}
                </div>
                <span className={cn(
                  "text-xs font-semibold px-2 py-0.5 rounded-full",
                  b.status === "OVER_BUDGET" ? "bg-red-900 text-red-300" :
                  b.status === "WARNING" ? "bg-yellow-900 text-yellow-300" :
                  "bg-emerald-900 text-emerald-300"
                )}>
                  {b.status.replace("_", " ")}
                </span>
              </div>
              <div className="bg-slate-800 rounded-full h-2 mb-2 overflow-hidden">
                <div
                  className={cn("h-2 rounded-full transition-all", b.status === "OVER_BUDGET" ? "bg-red-500" : b.status === "WARNING" ? "bg-yellow-500" : "bg-emerald-500")}
                  style={{ width: b.percentUsed }}
                />
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Spent: <span className="text-white">{b.spent}</span></span>
                <span>Budget: <span className="text-white">{b.budget}</span></span>
                <span>Remaining: <span className={b.status === "OVER_BUDGET" ? "text-red-400" : "text-emerald-400"}>{b.remaining}</span></span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
