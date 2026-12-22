import type { LoaderFunctionArgs } from "react-router";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

const COURSE_LEVELS = [
  { code: "HSK1-2.0", level: 1, label: "HSK1-2.0", displayLabel: "HSK 1 · 2.0", edition: "2.0" },
  { code: "HSK1-3.0", level: 1, label: "HSK1", displayLabel: "HSK 1 · 3.0", edition: "3.0" },
  { code: "HSK2-2.0", level: 2, label: "HSK2-2.0", displayLabel: "HSK 2 · 2.0", edition: "2.0" },
  { code: "HSK2-3.0", level: 2, label: "HSK2", displayLabel: "HSK 2 · 3.0", edition: "3.0" },
  { code: "HSK3-2.0", level: 3, label: "HSK3-2.0", displayLabel: "HSK 3 · 2.0", edition: "2.0" },
  { code: "HSK3-3.0", level: 3, label: "HSK3", displayLabel: "HSK 3 · 3.0", edition: "3.0" },
  { code: "HSK4-2.0", level: 4, label: "HSK4-2.0", displayLabel: "HSK 4 · 2.0", edition: "2.0" },
  { code: "HSK4-3.0", level: 4, label: "HSK4", displayLabel: "HSK 4 · 3.0", edition: "3.0" },
  { code: "HSK5-2.0", level: 5, label: "HSK5-2.0", displayLabel: "HSK 5 · 2.0", edition: "2.0" },
  { code: "HSK5-3.0", level: 5, label: "HSK5", displayLabel: "HSK 5 · 3.0", edition: "3.0" },
  { code: "HSK6-3.0", level: 6, label: "HSK6", displayLabel: "HSK 6 · 3.0", edition: "3.0" },
  { code: "HSK7-9-3.0", level: 7, label: "HSK7-9", displayLabel: "HSK 7–9 · 3.0", edition: "3.0" },
] as const;
const COURSE_CODES = COURSE_LEVELS.map(({ code }) => code);

type GameVocabularyItem = {
  id: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
  hsk: string;
  lesson: number;
};

type GameLesson = { order: number; title: string; wordCount: number };
type GameLevel = {
  level: number;
  label: string;
  displayLabel: string;
  courseCode: string;
  courseTitle: string;
  wordCount: number;
  lessons: GameLesson[];
};

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["student", "teacher", "admin"]);

  try {
    const [courses, customWords, latestEnrollment] = await Promise.all([
      prisma.course.findMany({
        where: { code: { in: COURSE_CODES }, status: "PUBLISHED" },
        orderBy: { hskLevel: "asc" },
        select: {
          code: true,
          hskLevel: true,
          title: true,
          lessons: {
            orderBy: { order: "asc" },
            select: {
              order: true,
              title: true,
              content: {
                select: {
                  id: true,
                  chinese: true,
                  pinyin: true,
                  translation: true,
                },
              },
            },
          },
        },
      }),
      prisma.shenbiVocabulary.findMany({
        where: { hskLevel: { gte: 1, lte: 7 } },
        orderBy: [{ hskLevel: "asc" }, { lesson: "asc" }, { chinese: "asc" }],
        select: {
          id: true,
          hskLevel: true,
          lesson: true,
          chinese: true,
          pinyin: true,
          translation: true,
        },
      }),
      user.role === "student"
        ? prisma.enrollment.findFirst({
            where: {
              userId: user.id,
              course: { is: { code: { in: COURSE_CODES }, status: "PUBLISHED" } },
            },
            orderBy: { createdAt: "desc" },
            select: { course: { select: { code: true } } },
          })
        : Promise.resolve(null),
    ]);

    const vocabulary: GameVocabularyItem[] = [];
    const levels: GameLevel[] = [];
    for (const levelInfo of COURSE_LEVELS) {
      const { code, level, label, displayLabel, edition } = levelInfo;
      const course = courses.find((candidate) => candidate.code === code);
      const levelCustomWords = edition === "3.0"
        ? customWords.filter((word) => word.hskLevel === level)
        : [];
      if (!course && levelCustomWords.length === 0) continue;

      const lessonMap = new Map<number, GameLesson>();
      const wordsBySourceKey = new Map<string, GameVocabularyItem>();

      for (const lesson of course?.lessons ?? []) {
        lessonMap.set(lesson.order, { order: lesson.order, title: lesson.title, wordCount: 0 });
        for (const word of lesson.content) {
          wordsBySourceKey.set(`${lesson.order}:${word.chinese}:${word.pinyin.trim()}`, {
            id: word.id,
            hanzi: word.chinese,
            pinyin: word.pinyin,
            meaning: word.translation,
            hsk: label,
            lesson: lesson.order,
          });
        }
      }

      for (const word of levelCustomWords) {
        if (!lessonMap.has(word.lesson)) {
          lessonMap.set(word.lesson, {
            order: word.lesson,
            title: `Bài ${word.lesson}`,
            wordCount: 0,
          });
        }
        wordsBySourceKey.set(`${word.lesson}:${word.chinese}:${word.pinyin.trim()}`, {
          id: word.id,
          hanzi: word.chinese,
          pinyin: word.pinyin,
          meaning: word.translation,
          hsk: label,
          lesson: word.lesson,
        });
      }

      const levelWords = [...wordsBySourceKey.values()];
      for (const word of levelWords) {
        const lesson = lessonMap.get(word.lesson);
        if (lesson) lesson.wordCount += 1;
      }
      vocabulary.push(...levelWords);

      levels.push({
        level,
        label,
        displayLabel,
        courseCode: code,
        courseTitle: course?.title ?? label,
        wordCount: levelWords.length,
        lessons: [...lessonMap.values()].sort((a, b) => a.order - b.order),
      });
    }

    const defaultLevel = latestEnrollment
      ? levels.find((level) => level.courseCode === latestEnrollment.course.code)?.label ?? null
      : null;

    return Response.json(
      { levels, vocabulary, defaultLevel },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Could not load Phi Dao vocabulary:", error);
    return Response.json(
      { error: "Không thể tải dữ liệu từ vựng Phi Đao." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
