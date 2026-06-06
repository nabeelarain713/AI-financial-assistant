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

  const search = searchParams.get("search")?.trim();
  const from = searchParams.get("from"); // ISO date string
  const to = searchParams.get("to");     // ISO date string

  // Parse YYYY-MM-DD as local midnight to avoid UTC offset shifting the date
  function parseLocal(str: string): Date {
    const [y, mo, d] = str.split("-").map(Number);
    return new Date(y, mo - 1, d);
  }

  let dateFilter = {};
  if (from || to) {
    dateFilter = {
      date: {
        ...(from ? { gte: parseLocal(from) } : {}),
        ...(to   ? { lte: new Date(parseLocal(to).getTime() + 86399999) } : {}),
      },
    };
  }

  const where = {
    userId,
    ...(category ? { category } : {}),
    ...(search ? { merchant: { contains: search } } : {}),
    ...dateFilter,
  };

  const transactions = await prisma.transaction.findMany({
    where,
    orderBy: { date: "desc" },
    take: limit,
    skip: offset,
  });

  const total = await prisma.transaction.count({ where });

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

export async function DELETE(req: Request) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const tx = await prisma.transaction.findFirst({ where: { id, userId } });
  if (!tx) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await prisma.transaction.delete({ where: { id } });
  return NextResponse.json({ success: true });
}
