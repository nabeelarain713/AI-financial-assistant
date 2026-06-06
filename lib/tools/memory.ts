import { prisma } from "@/lib/prisma";

export async function updateMemory(userId: string, key: string, value: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { success: false, message: "User not found." };

  const memory = JSON.parse(user.memory || "{}") as Record<string, string>;
  memory[key] = value;

  await prisma.user.update({
    where: { id: userId },
    data: { memory: JSON.stringify(memory) },
  });

  return {
    success: true,
    message: `Remembered: "${key}" = "${value}"`,
    storedKey: key,
    storedValue: value,
  };
}

export async function getUserMemory(userId: string): Promise<Record<string, string>> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return {};
  try {
    return JSON.parse(user.memory || "{}");
  } catch {
    return {};
  }
}
