# AI Financial Assistant

An AI-powered personal finance companion built as part of the Revonix Full Stack AI Engineer assessment.

**Live demo:** *(add Vercel URL here once deployed)*
**Repo:** https://github.com/nabeelarain713/AI-financial-assistant

---

## What It Does

A full-stack web app that lets users talk to their financial data in plain English, scan receipts, track budgets, and spot unusual spending — all backed by a real database and a tool-calling AI agent.

- **Conversational AI** — Ask "how much did I spend on groceries last month?" and get exact answers pulled from SQL, not hallucinated.
- **Receipt scanning** — Upload a photo of a receipt; the AI reads and records it automatically using a vision model.
- **Transactions page** — Browse, search by merchant, filter by date range and category, delete entries.
- **Spending analysis** — Category breakdowns, merchant totals, monthly trends.
- **Subscription detection** — Finds recurring charges automatically from transaction history.
- **Anomaly flagging** — Z-score analysis surfaces out-of-pattern spending.
- **Budget tracking** — Set monthly limits per category and track progress.
- **CSV import** — Import any bank export CSV with automatic duplicate detection.
- **Demo data** — 600+ realistic transactions loadable in one click.
- **User memory** — The assistant remembers context you share ("I get paid on the 1st").

---

## Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend + API | Next.js 14 (App Router) | Full-stack in one repo, API routes co-located with UI |
| Auth | Clerk | Free tier, zero boilerplate, multi-user by default |
| Database | SQLite via Prisma | Local, zero setup, instant queries |
| AI Chat | Groq — `llama-3.3-70b-versatile` | 30 RPM free tier (2× Gemini), fast tool calling |
| AI Vision | Groq — `llama-4-scout-17b-16e-instruct` | Vision + tool calling in a single API call |
| Styling | Tailwind CSS | Utility-first, consistent dark UI |

---

## Running Locally

### Prerequisites

- **Node.js 18+** — [nodejs.org](https://nodejs.org)
- **Clerk account (free)** — [clerk.com](https://clerk.com)
- **Groq API key (free)** — [console.groq.com/keys](https://console.groq.com/keys)

---

### Step 1 — Clone and install

```bash
git clone https://github.com/nabeelarain713/AI-financial-assistant.git
cd AI-financial-assistant
npm install
```

---

### Step 2 — Create a Clerk application

1. Go to [dashboard.clerk.com](https://dashboard.clerk.com) → **Create application**
2. Enable **Email** and/or **Google** as sign-in options
3. Go to **API Keys** and copy both keys:
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (starts with `pk_test_...`)
   - `CLERK_SECRET_KEY` (starts with `sk_test_...`)

---

### Step 3 — Get a Groq API key

1. Go to [console.groq.com/keys](https://console.groq.com/keys)
2. Click **Create API Key** and copy it (starts with `gsk_...`)

---

### Step 4 — Configure environment variables

Create `.env.local` in the project root:

```env
# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_key_here
CLERK_SECRET_KEY=sk_test_your_key_here

NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard

# Groq API
GROQ_API_KEY=gsk_your_key_here

# SQLite database (local file — no cloud setup needed)
DATABASE_URL="file:./dev.db"
```

Also create `.env` in the project root (used by Prisma CLI):

```env
DATABASE_URL="file:./dev.db"
```

---

### Step 5 — Set up the database

```bash
npm run db:push
```

This creates `prisma/dev.db` with all 7 tables.

---

### Step 6 — Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

### Step 7 — Sign up and explore

1. Create an account via the sign-up page
2. On the dashboard, click **"Load demo data"** for 600+ sample transactions
3. Try the **Chat** tab — ask anything about your spending
4. Try the **Transactions** tab — search, filter by date range, delete entries
5. Upload a receipt image in Chat to test the vision feature

---

## Available Scripts

```bash
npm run dev          # Start development server
npm run build        # Build for production
npm run db:push      # Push schema to database
npm run db:studio    # Open Prisma Studio (visual DB browser)
```

---

## Project Structure

```
app/
├── api/
│   ├── chat/            # AI agent endpoint
│   ├── dashboard/       # Dashboard summary data
│   ├── transactions/    # CRUD, search, delete, CSV import
│   ├── budget/          # Budget management
│   └── demo-data/       # Demo data loader
├── dashboard/
│   ├── page.tsx         # Overview with KPIs, trends, budgets
│   ├── transactions/    # Full transaction list with filters
│   ├── chat/            # AI chat interface
│   ├── import/          # CSV import UI
│   └── budget/          # Budget management UI
lib/
├── agent.ts             # Groq agentic loop + 9 tool declarations
├── tools/               # Tool implementations
│   ├── spending.ts      # Transaction queries
│   ├── summary.ts       # Monthly summaries
│   ├── subscriptions.ts # Recurring charge detection
│   ├── anomalies.ts     # Z-score anomaly detection
│   ├── budget.ts        # Budget CRUD
│   ├── memory.ts        # User preference storage
│   └── transactions.ts  # Transaction creation + summary updates
prisma/
└── schema.prisma        # 7-table database schema
```

---

## Approach

### The core design decision: tools over context-stuffing

The most important choice was **not** sending all transactions to the LLM. A naive approach would dump the user's last N transactions into the prompt and ask the model to reason over them. This breaks at scale, wastes tokens, and is inaccurate.

Instead, the app uses a **tool-calling agent loop**:

1. User message arrives at `/api/chat`
2. The Groq model reads the message and decides which tool to call
3. The tool runs a targeted SQL query (indexed, fast, exact)
4. The model formats the SQL result in plain English

A question like "what did I spend on groceries last month?" costs two API calls — one to decide the tool, one to format the answer. It never sends transaction data unless the model specifically requests it.

### 9 tools cover every finance question

| Tool | Purpose |
|---|---|
| `query_spending` | Transactions by period, category, merchant — with sort direction (asc/desc) |
| `get_monthly_summaries` | Pre-aggregated monthly totals for trend questions |
| `get_financial_summary` | Current month vs last month overview |
| `detect_subscriptions` | Rule-based recurring charge detection |
| `detect_anomalies` | Z-score based unusual spending |
| `check_budget` | Spent vs limit per category |
| `set_budget` | Create/update monthly budgets |
| `update_memory` | Persist user preferences for future conversations |
| `record_transaction` | Log a transaction (called after receipt vision scan) |

### Pre-computed monthly summaries

On every import or receipt recording, totals roll up into a `MonthlySummary` table indexed by `(userId, year, month, category)`. This means:
- "Am I spending more than usual?" reads ~12 rows, not thousands of transactions
- Trend queries stay fast as data grows to years of history

### Receipt scanning — one model, one call

Llama 4 Scout supports both vision and tool calling in the same request. The receipt image is passed directly in the user message content, the model reads it, extracts merchant/amount/date/category, and calls `record_transaction` — all in a single API call.

### Anomaly detection without ML

For each spending category, the app computes mean and standard deviation from the past 6 months, then flags the current month if it exceeds `mean + 1.8 × stddev`. This is fast, cheap, explainable, and has no false positives from model hallucination.

### Subscription detection without ML

Finds merchants where charges recur at consistent intervals (±5 days) and consistent amounts (±5%). The signal is strong enough that rule-based logic outperforms anything fancier here.

### Conversation context

Every message is persisted to SQLite (role, content, timestamp). The `conversationId` is stored in `localStorage` so context survives page refreshes. The last 6 turns are sent to the model on each request — enough for follow-up questions without burning tokens on old context.

---

## Progress

The project was built in layers, each commit adding a working slice:

1. **Auth + layout** — Clerk auth, dashboard shell, sidebar navigation
2. **Database schema** — 7-table Prisma schema with indexes for all common query patterns
3. **AI agent** — Groq tool-calling loop, all 9 tools, system prompt with user memory
4. **Dashboard** — KPI cards, monthly trend chart, category breakdown, budget status, recent transactions
5. **Chat UI** — Message history, image upload, suggested prompts, conversation persistence
6. **CSV import** — Flexible column matching, auto-category detection, duplicate deduplication
7. **Transactions page** — Full list with live search, date preset filters (This month / Last 3 months / Custom), category filter, pagination, delete
8. **Budget page** — Set limits, visual progress bars, over-budget warnings
9. **Demo data** — 600+ realistic transactions across 6 months and all categories
10. **Vision** — Receipt image scanning via Llama 4 Scout

---

## Trade-offs and Scoped-Out Items

| Decision | Trade-off |
|---|---|
| SQLite over cloud DB | Zero setup locally, but needs migration (e.g. Neon) for multi-region deployment |
| Groq free tier | 30 RPM limit — fine for personal use, paid tier for production |
| Last 6 turns of context | Keeps costs low; older turns are dropped. A production system would use sliding-window compression |
| No streaming responses | Adds complexity for marginal UX improvement in this scope |
| No real bank OAuth (Plaid) | Replaced with CSV import — covers the same data flow without OAuth complexity |
| No unit tests | Given time constraints, focused on correct architecture and working features over coverage |
| Images stored as base64 in DB | Simpler for local dev; production would use object storage (S3 / Vercel Blob) |
