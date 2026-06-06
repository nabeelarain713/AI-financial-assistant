import {
  GoogleGenerativeAI,
  SchemaType,
  type FunctionDeclaration,
  type Content,
  type Part,
} from "@google/generative-ai";
import { querySpending } from "@/lib/tools/spending";
import { detectSubscriptions } from "@/lib/tools/subscriptions";
import { detectAnomalies } from "@/lib/tools/anomalies";
import { checkBudget, setBudget } from "@/lib/tools/budget";
import { getMonthlySummaries, getFinancialSummary } from "@/lib/tools/summary";
import { updateMemory } from "@/lib/tools/memory";
import { createTransaction } from "@/lib/tools/transactions";
import type { Period } from "@/lib/utils";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

// ── Tool declarations ────────────────────────────────────────────────────────

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "query_spending",
    description:
      "Query the user's transaction history. Use for any question about spending amounts, specific purchases, categories, or merchants.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        period: {
          type: SchemaType.STRING,
          description:
            "Time period: this_month | last_month | last_3_months | last_6_months | this_year | last_year | all_time",
        },
        category: {
          type: SchemaType.STRING,
          description:
            "Filter by category: groceries | restaurants | utilities | entertainment | transport | subscriptions | health | shopping | income | other",
        },
        merchant: { type: SchemaType.STRING, description: "Partial merchant name filter" },
        groupBy: {
          type: SchemaType.STRING,
          description: "Group results: category | merchant | month",
        },
        limit: { type: SchemaType.INTEGER, description: "Max transactions to return (default 15)" },
        sortBy: { type: SchemaType.STRING, description: "Sort by: amount | date" },
      },
      required: ["period"],
    },
  },
  {
    name: "get_monthly_summaries",
    description:
      "Get pre-computed monthly spending summaries. Use for trend questions, comparing months, or understanding spending patterns over time. Much faster than scanning all transactions.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        months: { type: SchemaType.INTEGER, description: "How many past months to include" },
        category: { type: SchemaType.STRING, description: "Filter to a specific category (optional)" },
      },
      required: ["months"],
    },
  },
  {
    name: "get_financial_summary",
    description: "Get a high-level summary of the user's current financial state — current month, vs last month, and overall stats.",
    parameters: { type: SchemaType.OBJECT, properties: {} },
  },
  {
    name: "detect_subscriptions",
    description: "Identify recurring subscription charges the user may have forgotten about.",
    parameters: { type: SchemaType.OBJECT, properties: {} },
  },
  {
    name: "detect_anomalies",
    description: "Find unusual or out-of-pattern spending compared to the user's history.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        months: { type: SchemaType.INTEGER, description: "Months of history to use as baseline (default 6)" },
      },
    },
  },
  {
    name: "check_budget",
    description: "Check the user's budget status — how much they've spent vs their limit.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        category: { type: SchemaType.STRING, description: "Specific category to check, or omit for all" },
      },
    },
  },
  {
    name: "set_budget",
    description: "Create or update a monthly spending budget for a category.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        category: { type: SchemaType.STRING, description: "The spending category" },
        limitAmt: { type: SchemaType.NUMBER, description: "Monthly budget limit in dollars" },
      },
      required: ["category", "limitAmt"],
    },
  },
  {
    name: "update_memory",
    description:
      "Remember important user preferences or context for future conversations. Use when the user states a preference, pay date, income, or any personal context.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        key: {
          type: SchemaType.STRING,
          description: "A short descriptive key (e.g. pay_date, income, exclude_from_food)",
        },
        value: { type: SchemaType.STRING, description: "The value to remember" },
      },
      required: ["key", "value"],
    },
  },
  {
    name: "record_transaction",
    description:
      "Record a new transaction. Call this after reading a receipt image, or when the user wants to manually log an expense.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        merchant: { type: SchemaType.STRING, description: "Merchant or vendor name" },
        amount: { type: SchemaType.NUMBER, description: "Transaction amount in dollars (positive = expense)" },
        date: { type: SchemaType.STRING, description: "Date in YYYY-MM-DD format" },
        category: {
          type: SchemaType.STRING,
          description: "Category: groceries | restaurants | utilities | entertainment | transport | subscriptions | health | shopping | other",
        },
        description: { type: SchemaType.STRING, description: "Optional extra detail" },
      },
      required: ["merchant", "amount", "category"],
    },
  },
];

// ── Tool executor ────────────────────────────────────────────────────────────

async function executeTool(
  userId: string,
  name: string,
  args: Record<string, unknown>
): Promise<unknown> {
  switch (name) {
    case "query_spending":
      return querySpending(userId, {
        period: (args.period as Period) ?? "this_month",
        category: args.category as string | undefined,
        merchant: args.merchant as string | undefined,
        groupBy: args.groupBy as "category" | "merchant" | "month" | undefined,
        limit: args.limit as number | undefined,
        sortBy: args.sortBy as "amount" | "date" | undefined,
      });
    case "get_monthly_summaries":
      return getMonthlySummaries(userId, (args.months as number) ?? 6, args.category as string | undefined);
    case "get_financial_summary":
      return getFinancialSummary(userId);
    case "detect_subscriptions":
      return detectSubscriptions(userId);
    case "detect_anomalies":
      return detectAnomalies(userId, (args.months as number) ?? 6);
    case "check_budget":
      return checkBudget(userId, args.category as string | undefined);
    case "set_budget":
      return setBudget(userId, args.category as string, args.limitAmt as number);
    case "update_memory":
      return updateMemory(userId, args.key as string, args.value as string);
    case "record_transaction":
      return createTransaction(userId, {
        merchant: args.merchant as string,
        amount: args.amount as number,
        date: args.date as string | undefined,
        category: args.category as string,
        description: args.description as string | undefined,
        source: "manual",
      });
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

// ── Main agent call ──────────────────────────────────────────────────────────

export interface AgentMessage {
  role: "user" | "assistant";
  content: string;
}

export async function runAgent({
  userId,
  userMessage,
  imageBase64,
  imageMimeType,
  conversationHistory,
  userMemory,
}: {
  userId: string;
  userMessage: string;
  imageBase64?: string;
  imageMimeType?: string;
  conversationHistory: AgentMessage[];
  userMemory: Record<string, string>;
}): Promise<string> {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
    systemInstruction: buildSystemPrompt(userMemory),
    tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
    generationConfig: { temperature: 0.2 },
  });

  // Build conversation contents
  const contents: Content[] = [
    // Prior turns (last 10 for context, keeps cost low)
    ...conversationHistory.slice(-6).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }] as Part[],
    })),
    // Current user message, with optional image
    {
      role: "user" as const,
      parts: [
        ...(imageBase64
          ? [
              {
                inlineData: {
                  mimeType: (imageMimeType ?? "image/jpeg") as string,
                  data: imageBase64,
                },
              } as Part,
            ]
          : []),
        { text: userMessage } as Part,
      ],
    },
  ];

  // Agentic loop — max 5 rounds to prevent runaway costs
  let response = await model.generateContent({ contents });
  let currentContents = contents;

  for (let round = 0; round < 2; round++) {
    const candidate = response.response.candidates?.[0];
    if (!candidate) break;

    const functionCalls = response.response.functionCalls();
    if (!functionCalls || functionCalls.length === 0) break;

    // Execute all tool calls (parallel where safe)
    const toolResults = await Promise.all(
      functionCalls.map(async (call) => {
        let result: unknown;
        try {
          result = await executeTool(userId, call.name, call.args as Record<string, unknown>);
        } catch (err) {
          result = { error: `Tool execution failed: ${err instanceof Error ? err.message : String(err)}` };
        }
        return {
          functionResponse: {
            name: call.name,
            response: result as Record<string, unknown>,
          },
        };
      })
    );

    // Append model turn + tool results and continue
    currentContents = [
      ...currentContents,
      { role: "model" as const, parts: candidate.content.parts },
      { role: "user" as const, parts: toolResults.map((r) => ({ functionResponse: r.functionResponse })) as Part[] },
    ];

    response = await model.generateContent({ contents: currentContents });
  }

  return response.response.text() || "I was unable to generate a response. Please try again.";
}

function buildSystemPrompt(memory: Record<string, string>): string {
  const today = new Date().toISOString().split("T")[0];
  const memoryLines =
    Object.keys(memory).length > 0
      ? Object.entries(memory)
          .map(([k, v]) => `  • ${k}: ${v}`)
          .join("\n")
      : "  (none stored yet)";

  return `You are a personal finance assistant. You help users understand their spending, spot patterns, track budgets, and make smart financial decisions.

Today's date: ${today}

User context you have remembered:
${memoryLines}

Guidelines:
- Be concise and specific. Lead with numbers when you have them.
- Use tools to look up data before answering spending questions — never guess amounts.
- For trend questions ("am I spending more?"), use get_monthly_summaries — it's fast and covers long histories.
- For "what are my subscriptions?" always call detect_subscriptions.
- When a user mentions a preference or personal fact ("I get paid on the 1st"), call update_memory immediately.
- When analysing a receipt image, extract merchant, amount, date, and category, then call record_transaction.
- If you cannot answer from available data, say so clearly — do not fabricate numbers.
- Format amounts as USD currency. Keep responses scannable.
- Categories: groceries, restaurants, utilities, entertainment, transport, subscriptions, health, shopping, income, other.`;
}
