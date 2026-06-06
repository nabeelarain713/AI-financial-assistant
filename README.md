# Finance Assistant — AI-powered Personal Finance App

An AI-driven, multi-user personal finance companion built for the Revonix Full Stack AI Engineer assessment.

## What it does

- **Conversational AI** — Chat with your finances in plain English. Powered by Gemini 2.0 Flash with tool-calling.
- **Receipt scanning** — Upload a photo of a receipt; the AI extracts and records the transaction.
- **Spending analysis** — Ask "how much did I spend on groceries last month?" — answers come from SQL, not guesswork.
- **Subscription detection** — Rule-based detection of recurring charges from your history.
- **Anomaly flagging** — Statistical Z-score analysis to surface out-of-pattern spending.
- **Budget tracking** — Set per-category monthly limits and track progress.
- **User memory** — The assistant remembers context you tell it ("I get paid on the 1st").
- **CSV import** — Import any bank export CSV; duplicates are automatically skipped.
- **Demo data** — Load 600+ realistic transactions in one click to explore the app.

## Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend + API | Next.js 14 (App Router) | Full-stack in one repo |
| Auth | Clerk | Free tier, zero boilerplate, multi-user by default |
| Database | SQLite via Prisma | Truly local, no cloud DB setup needed |
| AI | Google Gemini 2.0 Flash | Free tier (1500 req/day), handles text + vision + function calling |
| Styling | Tailwind CSS | Fast, consistent |

## Quick Start

### 1. Prerequisites

- Node.js 18+
- A [Clerk](https://clerk.com) account (free) — create an app, get your API keys
- A [Gemini API key](https://aistudio.google.com/app/apikey) (free)

### 2. Clone and install

```bash
git clone <repo-url>
cd ai-financial-assistant
npm install
```

### 3. Configure environment

Edit `.env.local` and fill in your keys:

```env
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
GEMINI_API_KEY=AIza...
DATABASE_URL="file:./dev.db"
```

### 4. Set up the database

```bash
npm run db:push
```

### 5. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), sign up, and click **"Load demo data"** on the dashboard.

### Optional: Seed via CLI

After signing up, find your Clerk user ID (Clerk dashboard → Users → click your user → copy the ID starting with `user_`), then:

```bash
npx tsx scripts/seed.ts user_abc123...
```

---

## Architecture decisions

### Query routing via Gemini tool-calling

The central design decision is **not** sending all transactions to the LLM. Instead:

1. The user's message arrives at `/api/chat`
2. Gemini decides which **tool** to call (spending query, subscription detection, anomaly check, etc.)
3. The tool executes a targeted SQL query and returns structured data
4. Gemini formats the response in plain English

This means a simple question like "how much did I spend on groceries?" costs one tool call + one formatting call — not a full context dump.

### Pre-computed monthly summaries

On every CSV import or receipt recording, we rebuild a `monthly_summaries` table. This means:
- "Am I spending more than usual?" reads ~12 rows, not 5,000 transactions
- Scales to years of history with constant latency

### Handling large context

The `get_monthly_summaries` tool lets the LLM reason over years of data by working with pre-aggregated rows. The `query_spending` tool handles recent/specific lookups with SQL filters. This separates "big picture" from "detail" queries.

### Anomaly detection

Pure statistics — no LLM for this. For each category, we compute mean + standard deviation from the past N months, then flag the current month if spending exceeds `mean + 1.8 * stddev`. Fast, cheap, explainable.

### Subscription detection

Rule-based: find merchants where charges recur at consistent intervals (±5 days) with consistent amounts (±5%). No ML needed — the signal is strong.

### Receipts

Gemini's multimodal capability handles blurry, rotated, or cropped images natively. The system prompt instructs it to extract what it can and record the transaction even with partial data, gracefully noting uncertainty.

---

## What was intentionally scoped out

- **Real bank OAuth (Plaid/MX)** — replaced with CSV import and a mock demo dataset. The import route accepts any bank export CSV format with flexible column matching.
- **Streaming responses** — adds complexity for marginal UX gain in this context.
- **Push notifications** — would need background jobs (e.g. Inngest or cron). The assistant proactively surfaces budget warnings in-conversation instead.
- **Vectorstore/RAG** — not needed when SQL aggregations are the right tool. I'd add it if the assistant needed to search transaction *descriptions* full-text.
- **Unit/integration tests** — given the 6h constraint, I focused on correct architecture over coverage.

---

## Assumptions

- Positive transaction amounts = expenses; negative = income/refunds
- All amounts in USD
- Categories are a fixed enum; the import route auto-detects from merchant name if not provided
- Clerk manages all auth state; user IDs are stable Clerk user IDs

## Trade-offs

| Decision | Trade-off |
|---|---|
| SQLite (local) vs Supabase | Simpler setup, but can't scale multi-region. Switch `DATABASE_URL` to Postgres for production. |
| Gemini 2.0 Flash | Free tier has rate limits (15 RPM). For production, paid tier removes this. |
| Rebuild summaries on import | Simple and correct, but O(n) on transaction count. For millions of transactions, switch to incremental updates. |
| In-memory conversation history (last 10 messages) | Keeps costs low; older context is lost. For production, use a sliding window with summary compression. |
