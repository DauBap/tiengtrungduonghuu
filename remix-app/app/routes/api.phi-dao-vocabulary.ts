import type { LoaderFunctionArgs } from "react-router";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

const COURSE_CODES = [
  "HSK1-3.0",
  "HSK2-3.0",
  "HSK3-3.0",
  "HSK4-3.0",
  "HSK5-3.0",
  "HSK6-3.0",
  "HSK7-9-3.0",
];

const HSK_LABELS = ["HSK1", "HSK2", "HSK3", "HSK4", "HSK5", "HSK6", "HSK7-9"];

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
  courseTitle: string;
  wordCount: number;
  lessons: GameLesson[];
};

export async function loader({ request }: LoaderFunctionArgs) {
  await requireRole(request, ["student", "teacher", "admin"]);

  try {
    const [courses, customWords] = await Promise.all([
      prisma.course.findMany({
        where: { code: { in: COURSE_CODES }, status: "PUBLISHED" },
        orderBy: { hskLevel: "asc" },
        select: {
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
    ]);

    const vocabulary: GameVocabularyItem[] = [];
    const levels: GameLevel[] = [];
    for (const [index, label] of HSK_LABELS.entries()) {
      const level = index + 1;
      const course = courses.find((candidate) => candidate.hskLevel === level);
      const levelCustomWords = customWords.filter((word) => word.hskLevel === level);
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
        courseTitle: course?.title ?? label,
        wordCount: levelWords.length,
        lessons: [...lessonMap.values()].sort((a, b) => a.order - b.order),
      });
    }

    return Response.json(
      { levels, vocabulary },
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
