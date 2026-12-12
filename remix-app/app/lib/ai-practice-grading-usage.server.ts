import { prisma } from "~/lib/prisma.server";
import { AI_PRACTICE_DAILY_LIMIT, getVietnamUsageDate } from "~/lib/ai-practice-grading-usage";

export async function getDailyGradingRemaining(userId: string, usageDate = getVietnamUsageDate()) {
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    SELECT "count"
    FROM "AiPracticeDailyUsage"
    WHERE "userId" = ${userId} AND "usageDate" = ${usageDate}::date
  `;
  return Math.max(0, AI_PRACTICE_DAILY_LIMIT - (rows[0]?.count ?? 0));
}

export async function reserveDailyGradingUse(userId: string, usageDate = getVietnamUsageDate()) {
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "AiPracticeDailyUsage" ("userId", "usageDate", "count", "updatedAt")
    VALUES (${userId}, ${usageDate}::date, 1, NOW())
    ON CONFLICT ("userId", "usageDate")
    DO UPDATE SET
      "count" = "AiPracticeDailyUsage"."count" + 1,
      "updatedAt" = NOW()
    WHERE "AiPracticeDailyUsage"."count" < ${AI_PRACTICE_DAILY_LIMIT}
    RETURNING "count"
  `;
  return rows.length > 0;
}

export async function releaseDailyGradingUse(userId: string, usageDate: string) {
  await prisma.$executeRaw`
    UPDATE "AiPracticeDailyUsage"
    SET "count" = "count" - 1, "updatedAt" = NOW()
    WHERE "userId" = ${userId}
      AND "usageDate" = ${usageDate}::date
      AND "count" > 0
  `;
}
