import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runAgent } from "@/lib/agent";
import { getOrCreateUser } from "@/lib/db";
import { getUserMemory } from "@/lib/tools/memory";

export async function POST(req: Request) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const clerkUser = await currentUser();
  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? "";

  const body = await req.json();
  const { message, imageBase64, imageMimeType, conversationId } = body as {
    message: string;
    imageBase64?: string;
    imageMimeType?: string;
    conversationId?: string;
  };

  if (!message?.trim() && !imageBase64) {
    return NextResponse.json({ error: "Message or image required" }, { status: 400 });
  }

  await getOrCreateUser(userId, email);

  // Get or create conversation
  let conversation;
  if (conversationId) {
    conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      include: { messages: { orderBy: { createdAt: "asc" }, take: 20 } },
    });
  }
  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: { userId, title: message?.slice(0, 60) || "Receipt upload" },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
  }

  const history = (conversation.messages ?? []).map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  const userMemory = await getUserMemory(userId);

  // Save user message
  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      role: "user",
      content: message || "(image upload)",
      imageData: imageBase64,
    },
  });

  let assistantReply: string;
  try {
    assistantReply = await runAgent({
      userId,
      userMessage: message || "Please read this receipt and record the expense.",
      imageBase64,
      imageMimeType,
      conversationHistory: history,
      userMemory,
    });
  } catch (err) {
    console.error("Agent error:", err);
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error("Agent error message:", errMsg);

    if (errMsg.includes("429") || errMsg.includes("quota") || errMsg.includes("RESOURCE_EXHAUSTED")) {
      assistantReply = `Gemini API quota/rate limit hit. Raw error: ${errMsg.slice(0, 300)}`;
    } else if (errMsg.includes("API_KEY") || errMsg.includes("INVALID") || errMsg.includes("403")) {
      assistantReply = `Invalid or unauthorized Gemini API key. Raw error: ${errMsg.slice(0, 300)}`;
    } else {
      assistantReply = `Agent error: ${errMsg.slice(0, 300)}`;
    }
  }

  // Save assistant reply
  await prisma.message.create({
    data: { conversationId: conversation.id, role: "assistant", content: assistantReply },
  });

  return NextResponse.json({
    reply: assistantReply,
    conversationId: conversation.id,
  });
}

export async function GET(req: Request) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const conversationId = searchParams.get("conversationId");

  if (conversationId) {
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conversation) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(conversation);
  }

  const conversations = await prisma.conversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 20,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  return NextResponse.json(conversations);
}
