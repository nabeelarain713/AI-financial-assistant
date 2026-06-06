import Groq from "groq-sdk";
import type {
  ChatCompletionMessageParam,
  ChatCompletionTool,
  ChatCompletionAssistantMessageParam,
} from "groq-sdk/resources/chat/completions";
import { querySpending } from "@/lib/tools/spending";
import { detectSubscriptions } from "@/lib/tools/subscriptions";
import { detectAnomalies } from "@/lib/tools/anomalies";
import { checkBudget, setBudget } from "@/lib/tools/budget";
import { getMonthlySummaries, getFinancialSummary } from "@/lib/tools/summary";
import { updateMemory } from "@/lib/tools/memory";
import { createTransaction } from "@/lib/tools/transactions";
import type { Period } from "@/lib/utils";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const MODEL_TEXT   = "llama-3.3-70b-versatile";
const MODEL_VISION = "meta-llama/llama-4-scout-17b-16e-instruct"; // vision + tool calling

// ── Tool declarations (OpenAI format) ───────────────────────────────────────

const TOOLS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "query_spending",
      description:
        "Query the user's transaction history. Use for any question about spending amounts, specific purchases, categories, or merchants.",
      parameters: {
        type: "object",
        properties: {
          period: {
            type: "string",
            description:
              "Time period: this_month | last_month | last_3_months | last_6_months | this_year | last_year | all_time",
          },
          category: {
            type: "string",
            description:
              "Filter by category: groceries | restaurants | utilities | entertainment | transport | subscriptions | health | shopping | income | other",
          },
          merchant: { type: "string", description: "Partial merchant name filter" },
          groupBy: {
            type: "string",
            description: "Group results: category | merchant | month",
          },
          limit: { description: "Max transactions to return as a plain integer, e.g. 5 (default 15)" },
          sortBy: { type: "string", description: "Sort by: amount | date" },
          sortOrder: { type: "string", description: "Sort direction: asc | desc (default desc). Use asc to find smallest/cheapest." },
        },
        required: ["period"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_monthly_summaries",
      description:
        "Get pre-computed monthly spending summaries. Use for trend questions, comparing months, or understanding spending patterns over time.",
      parameters: {
        type: "object",
        properties: {
          months: { description: "How many past months to include as a plain integer, e.g. 6" },
          category: { type: "string", description: "Filter to a specific category (optional)" },
        },
        required: ["months"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_financial_summary",
      description:
        "Get a high-level summary of the user's current financial state — current month, vs last month, and overall stats.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "detect_subscriptions",
      description: "Identify recurring subscription charges the user may have forgotten about.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "detect_anomalies",
      description: "Find unusual or out-of-pattern spending compared to the user's history.",
      parameters: {
        type: "object",
        properties: {
          months: { description: "Months of history to use as baseline as a plain integer, e.g. 6 (default 6)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_budget",
      description: "Check the user's budget status — how much they've spent vs their limit.",
      parameters: {
        type: "object",
        properties: {
          category: { type: "string", description: "Specific category to check, or omit for all" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_budget",
      description: "Create or update a monthly spending budget for a category.",
      parameters: {
        type: "object",
        properties: {
          category: { type: "string", description: "The spending category" },
          limitAmt: { type: "number", description: "Monthly budget limit in dollars" },
        },
        required: ["category", "limitAmt"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_memory",
      description:
        "Remember important user preferences or context for future conversations.",
      parameters: {
        type: "object",
        properties: {
          key: { type: "string", description: "A short descriptive key (e.g. pay_date, income)" },
          value: { type: "string", description: "The value to remember" },
        },
        required: ["key", "value"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "record_transaction",
      description:
        "Record a new transaction. Call this after reading a receipt image, or when the user wants to manually log an expense.",
      parameters: {
        type: "object",
        properties: {
          merchant: { type: "string", description: "Merchant or vendor name" },
          amount: { description: "Transaction amount in dollars as a plain number, e.g. 50.75" },
          date: { type: "string", description: "Date in YYYY-MM-DD format" },
          category: {
            type: "string",
            description:
              "Category: groceries | restaurants | utilities | entertainment | transport | subscriptions | health | shopping | other",
          },
          description: { type: "string", description: "Optional extra detail" },
        },
        required: ["merchant", "amount", "category"],
      },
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
        limit: args.limit !== undefined ? parseInt(String(args.limit), 10) : undefined,
        sortBy: args.sortBy as "amount" | "date" | undefined,
        sortOrder: args.sortOrder as "asc" | "desc" | undefined,
      });
    case "get_monthly_summaries":
      return getMonthlySummaries(userId, args.months !== undefined ? parseInt(String(args.months), 10) : 6, args.category as string | undefined);
    case "get_financial_summary":
      return getFinancialSummary(userId);
    case "detect_subscriptions":
      return detectSubscriptions(userId);
    case "detect_anomalies":
      return detectAnomalies(userId, args.months !== undefined ? parseInt(String(args.months), 10) : 6);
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
  // Llama 4 Scout handles vision + tool calling in one call.
  // Fall back to the text-only model when no image is attached.
  const model = imageBase64 ? MODEL_VISION : MODEL_TEXT;

  // Build the user content — plain string for text, array for image+text
  const userContent: ChatCompletionMessageParam["content"] = imageBase64
    ? [
        {
          type: "image_url" as const,
          image_url: { url: `data:${imageMimeType ?? "image/jpeg"};base64,${imageBase64}` },
        },
        {
          type: "text" as const,
          text: `${userMessage}\n\nPlease read this receipt image and record the transaction using the record_transaction tool.`,
        },
      ]
    : userMessage;

  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: buildSystemPrompt(userMemory) },
    ...conversationHistory.slice(-6).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user" as const, content: userContent },
  ];

  // Agentic loop — max 2 rounds of tool calling
  for (let round = 0; round < 2; round++) {
    const response = await groq.chat.completions.create({
      model,
      messages,
      tools: TOOLS,
      tool_choice: "auto",
      temperature: 0.2,
      max_tokens: 1024,
    });

    const assistantMessage = response.choices[0].message as ChatCompletionAssistantMessageParam;
    messages.push(assistantMessage);

    const toolCalls = assistantMessage.tool_calls;
    if (!toolCalls || toolCalls.length === 0) {
      const content = assistantMessage.content;
      return typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content.map((p) => p.text).join("")
          : "I was unable to generate a response. Please try again.";
    }

    // Execute all tool calls, coercing amount to number before passing args
    await Promise.all(
      toolCalls.map(async (call) => {
        let result: unknown;
        try {
          const args = JSON.parse(call.function.arguments) as Record<string, unknown>;
          if (call.function.name === "record_transaction" && args.amount !== undefined) {
            const n = parseFloat(String(args.amount).replace(/[^0-9.]/g, ""));
            args.amount = isNaN(n) ? 0 : n;
          }
          result = await executeTool(userId, call.function.name, args);
        } catch (err) {
          result = { error: `Tool execution failed: ${err instanceof Error ? err.message : String(err)}` };
        }
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(result),
        });
      })
    );
  }

  // Final response after tool rounds
  const final = await groq.chat.completions.create({
    model,
    messages,
    temperature: 0.2,
    max_tokens: 1024,
  });

  const finalContent = final.choices[0].message.content;
  return typeof finalContent === "string"
    ? finalContent
    : "I was unable to generate a response. Please try again.";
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
