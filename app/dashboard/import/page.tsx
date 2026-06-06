"use client";

import { useState, useRef } from "react";
import Papa from "papaparse";
import { Upload, CheckCircle, AlertCircle, FileText } from "lucide-react";

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<{ imported: number; skipped: number; duplicates: number; errors: string[]; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => {
    setFile(f);
    setResult(null);
    setError("");
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f?.name.endsWith(".csv")) handleFile(f);
    else setError("Please drop a CSV file.");
  };

  const handleImport = async () => {
    if (!file) return;
    setLoading(true);
    setError("");

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const res = await fetch("/api/transactions/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rows: results.data }),
          });
          const data = await res.json();
          setResult(data);
        } catch {
          setError("Import failed. Please try again.");
        } finally {
          setLoading(false);
        }
      },
      error: (err) => {
        setError(`CSV parse error: ${err.message}`);
        setLoading(false);
      },
    });
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Import Transactions</h2>
        <p className="text-slate-400 text-sm mt-1">Upload a CSV file with your transaction history. Duplicate entries are automatically skipped.</p>
      </div>

      {/* Expected format */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <p className="text-xs font-semibold text-slate-400 mb-2">Expected CSV columns (flexible naming):</p>
        <div className="font-mono text-xs text-slate-300 bg-slate-950 rounded-lg p-3">
          date, merchant, amount, category, description (optional)
        </div>
        <p className="text-xs text-slate-500 mt-2">Category will be auto-detected if missing. Amount should be positive numbers.</p>
      </div>

      {/* Drop zone */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => fileRef.current?.click()}
        className="border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-10 text-center cursor-pointer transition-colors"
      >
        <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
        <Upload className="mx-auto mb-3 text-slate-500" size={32} />
        {file ? (
          <div className="flex items-center justify-center gap-2 text-indigo-400">
            <FileText size={16} />
            <span className="text-sm font-medium">{file.name}</span>
          </div>
        ) : (
          <>
            <p className="text-slate-300 font-medium">Drop your CSV here</p>
            <p className="text-slate-500 text-sm mt-1">or click to browse</p>
          </>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 text-red-400 bg-red-950 border border-red-800 rounded-lg p-3 text-sm">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      <button
        onClick={handleImport}
        disabled={!file || loading}
        className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-medium py-2.5 rounded-xl transition-colors"
      >
        {loading ? "Importing…" : "Import transactions"}
      </button>

      {result && (
        <div className={`border rounded-xl p-4 space-y-2 ${result.imported > 0 ? "bg-emerald-950 border-emerald-800" : "bg-slate-900 border-slate-700"}`}>
          <div className="flex items-center gap-2">
            <CheckCircle className="text-emerald-400" size={18} />
            <p className="text-sm font-medium text-white">{result.message}</p>
          </div>
          <div className="grid grid-cols-3 gap-3 mt-2">
            <div className="text-center"><p className="text-xl font-bold text-emerald-400">{result.imported}</p><p className="text-xs text-slate-400">Imported</p></div>
            <div className="text-center"><p className="text-xl font-bold text-yellow-400">{result.duplicates}</p><p className="text-xs text-slate-400">Duplicates</p></div>
            <div className="text-center"><p className="text-xl font-bold text-slate-400">{result.skipped}</p><p className="text-xs text-slate-400">Skipped</p></div>
          </div>
          {result.errors.length > 0 && (
            <div className="mt-2 text-xs text-red-400 space-y-0.5">
              {result.errors.map((e, i) => <p key={i}>{e}</p>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
