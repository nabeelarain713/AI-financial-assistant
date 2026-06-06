import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOrCreateUser } from "@/lib/db";

export async function GET(req: Request) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "50"), 200);
  const offset = parseInt(searchParams.get("offset") ?? "0");
  const category = searchParams.get("category");

  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      ...(category ? { category } : {}),
    },
    orderBy: { date: "desc" },
    take: limit,
    skip: offset,
  });

  const total = await prisma.transaction.count({ where: { userId } });

  return NextResponse.json({ transactions, total });
}

export async function POST(req: Request) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? "";
  await getOrCreateUser(userId, email);

  const body = await req.json();
  const { merchant, amount, date, category, description } = body;

  if (!merchant || !amount || !category) {
    return NextResponse.json({ error: "merchant, amount, category required" }, { status: 400 });
  }

  const tx = await prisma.transaction.create({
    data: {
      userId,
      merchant,
      amount: parseFloat(amount),
      date: date ? new Date(date) : new Date(),
      category,
      description,
      source: "manual",
    },
  });

  return NextResponse.json(tx, { status: 201 });
}
