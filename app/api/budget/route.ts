import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { checkBudget, setBudget } from "@/lib/tools/budget";

export async function GET(req: Request) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") ?? undefined;

  const result = await checkBudget(userId, category);
  return NextResponse.json(result);
}

export async function POST(req: Request) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { category, limitAmt } = await req.json();
  if (!category || !limitAmt) {
    return NextResponse.json({ error: "category and limitAmt required" }, { status: 400 });
  }

  const result = await setBudget(userId, category, parseFloat(limitAmt));
  return NextResponse.json(result);
}
