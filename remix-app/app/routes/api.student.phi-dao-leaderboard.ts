import { randomUUID } from "node:crypto";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { z } from "zod";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

const HSK_LEVELS = [
  "HSK1",
  "HSK2",
  "HSK3",
  "HSK4",
  "HSK5",
  "HSK6",
  "HSK7-9",
  "HSK1-2.0",
  "HSK2-2.0",
  "HSK3-2.0",
  "HSK4-2.0",
  "HSK5-2.0",
] as const;
const hskSchema = z.enum(HSK_LEVELS);
const modeSchema = z.enum(["stage", "time60"]);
const leaderboardQuerySchema = z.object({
  hsk: hskSchema,
  mode: modeSchema,
});
const highScoreSchema = z.object({
  hsk: hskSchema,
  mode: modeSchema,
  score: z.number().int().min(0).max(100_000),
  cpm: z.number().int().min(0).max(10_000),
});

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["student"]);

  const url = new URL(request.url);
  const filters = leaderboardQuerySchema.safeParse({
    hsk: url.searchParams.get("hsk"),
    mode: url.searchParams.get("mode"),
  });
  if (!filters.success) {
    return Response.json(
      { error: "Bộ lọc bảng xếp hạng không hợp lệ." },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const { hsk, mode } = filters.data;
  try {
    const [scores, personalScores] = await Promise.all([
      prisma.phiDaoHighScore.findMany({
        where: {
          hsk,
          mode,
          user: {
            role: "student",
            isActive: true,
            isActivated: true,
            deletedAt: null,
          },
        },
        orderBy: [
          { score: "desc" },
          { cpm: "desc" },
          { achievedAt: "asc" },
          { userId: "asc" },
        ],
        take: 20,
        select: {
          userId: true,
          hsk: true,
          mode: true,
          score: true,
          cpm: true,
          achievedAt: true,
          user: { select: { name: true } },
        },
      }),
      prisma.phiDaoHighScore.findMany({
        where: {
          userId: user.id,
          hsk,
          mode,
        },
        orderBy: [
          { score: "desc" },
          { cpm: "desc" },
          { achievedAt: "asc" },
          { userId: "asc" },
        ],
        take: 1,
        select: { hsk: true, score: true, cpm: true, achievedAt: true },
      }),
    ]);

    const seenUsers = new Set<string>();
    const entries = scores.filter((score) => {
      if (seenUsers.has(score.userId)) return false;
      seenUsers.add(score.userId);
      return true;
    }).slice(0, 20);
    const personalScore = personalScores[0];
    let myStanding: { score: number; rank: number } | null = null;

    if (personalScore) {
      const usersAhead = await prisma.phiDaoHighScore.groupBy({
        by: ["userId"],
        where: {
          hsk,
          mode,
          user: {
            role: "student",
            isActive: true,
            isActivated: true,
            deletedAt: null,
          },
          OR: [
            { score: { gt: personalScore.score } },
            { score: personalScore.score, cpm: { gt: personalScore.cpm } },
            {
              score: personalScore.score,
              cpm: personalScore.cpm,
              achievedAt: { lt: personalScore.achievedAt },
            },
            {
              score: personalScore.score,
              cpm: personalScore.cpm,
              achievedAt: personalScore.achievedAt,
              userId: { lt: user.id },
            },
          ],
        },
      });
      myStanding = { score: personalScore.score, rank: usersAhead.length + 1 };
    }

    return Response.json(
      {
        entries: entries.map((entry) => ({
          name: entry.user.name,
          hsk: entry.hsk,
          mode: entry.mode,
          score: entry.score,
          cpm: entry.cpm,
          achievedAt: entry.achievedAt.toISOString(),
        })),
        myStanding,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Could not load Phi Dao leaderboard:", error);
    return Response.json(
      { error: "Không thể tải bảng xếp hạng Phi Đao." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const user = await requireRole(request, ["student"]);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Dữ liệu điểm không hợp lệ." }, { status: 400 });
  }

  const parsed = highScoreSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Không thể lưu điểm: dữ liệu không hợp lệ." }, { status: 400 });
  }

  const { hsk, mode, score, cpm } = parsed.data;
  const achievedAt = new Date();
  try {
    await prisma.$executeRaw`
      INSERT INTO "PhiDaoHighScore" ("id", "userId", "hsk", "mode", "score", "cpm", "achievedAt")
      VALUES (${randomUUID()}, ${user.id}, ${hsk}, ${mode}, ${score}, ${cpm}, ${achievedAt})
      ON CONFLICT ("userId", "hsk", "mode") DO UPDATE
      SET "score" = EXCLUDED."score",
          "cpm" = EXCLUDED."cpm",
          "achievedAt" = EXCLUDED."achievedAt"
      WHERE EXCLUDED."score" > "PhiDaoHighScore"."score"
         OR (
           EXCLUDED."score" = "PhiDaoHighScore"."score"
           AND EXCLUDED."cpm" > "PhiDaoHighScore"."cpm"
         )
    `;

    const best = await prisma.phiDaoHighScore.findUnique({
      where: { userId_hsk_mode: { userId: user.id, hsk, mode } },
      select: { score: true, cpm: true },
    });
    if (!best) throw new Error("The high-score upsert did not return a record.");

    return Response.json(
      { best },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Could not save Phi Dao high score:", error);
    return Response.json(
      { error: "Không thể lưu điểm vào bảng xếp hạng Phi Đao." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
