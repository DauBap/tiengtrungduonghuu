import hsk1PracticeSource from "../content/hsk1-practice.json";
import hsk2PracticeSource from "../content/hsk2-practice.json";
import hsk3PracticeSource from "../content/hsk3-practice.json";
import hsk4PracticeSource from "../content/hsk4-practice.json";
import {
  getHskPracticeCourse,
  hskPracticeContentSchema,
  hskPracticeProgressSchema,
  hskPracticeSubmissionViewSchema,
  isHskPracticeCourseCode,
  isHskPracticeProgressWithinLessonCount,
  type HskPracticeProgress,
} from "./hsk-practice";
import { prisma } from "./prisma.server";

const CONTENT_IDS = {
  "HSK1-3.0": "new-hsk-1",
  "HSK2-3.0": "new-hsk-2",
  "HSK3-3.0": "new-hsk-3",
  "HSK4-3.0": "new-hsk-4",
} as const;

const PRACTICE_SOURCES = {
  "HSK1-3.0": hsk1PracticeSource,
  "HSK2-3.0": hsk2PracticeSource,
  "HSK3-3.0": hsk3PracticeSource,
  "HSK4-3.0": hsk4PracticeSource,
};

export async function getHskPracticeTabData(
  userId: string,
  userName: string,
  courseCode: string,
  lessonIndex: number,
  lessonId: string,
) {
  if (!isHskPracticeCourseCode(courseCode)) {
    throw new Error(`Unsupported HSK practice course ${courseCode}.`);
  }
  const course = getHskPracticeCourse(courseCode);
  if (!course || lessonIndex < 0 || lessonIndex >= course.lessonCount) {
    throw new Error(`Invalid HSK practice lesson index ${lessonIndex} for ${courseCode}.`);
  }

  const [content, savedProgress, savedSubmissions] = await Promise.all([
    prisma.hskPracticeContent.upsert({
      where: { id: CONTENT_IDS[courseCode] },
      create: { id: CONTENT_IDS[courseCode], content: PRACTICE_SOURCES[courseCode] },
      update: {},
      select: { content: true },
    }),
    prisma.hskPracticeProgress.findUnique({
      where: { userId_courseCode: { userId, courseCode } },
      select: { state: true },
    }),
    prisma.translationSubmission.findMany({
      where: { studentId: userId, lessonId, source: "HSK_PRACTICE" },
      orderBy: { submittedAt: "desc" },
      select: {
        id: true,
        status: true,
        score: true,
        maxScore: true,
        teacherComment: true,
        answers: true,
      },
    }),
  ]);
  const parsedContent = hskPracticeContentSchema.parse(content.content);
  if (parsedContent.L.length !== course.lessonCount) {
    throw new Error(`HSK ${course.level} practice content has ${parsedContent.L.length} lessons; expected ${course.lessonCount}.`);
  }
  const lesson = parsedContent.L[lessonIndex];
  if (!lesson) throw new Error(`HSK ${course.level} practice content is missing lesson ${lessonIndex + 1}.`);
  const progress: HskPracticeProgress = savedProgress
    ? hskPracticeProgressSchema.parse(savedProgress.state)
    : { name: userName, cur: lessonIndex, l: {}, py: false };
  if (!isHskPracticeProgressWithinLessonCount(progress, course.lessonCount)) {
    throw new Error(`HSK ${course.level} saved progress contains an invalid lesson index.`);
  }

  const latestSubmissionBySection = new Map<number, ReturnType<typeof hskPracticeSubmissionViewSchema.parse>>();
  for (const submission of savedSubmissions) {
    if (!Array.isArray(submission.answers) || submission.answers.length === 0) {
      throw new Error(`HSK practice submission ${submission.id} has no answer data.`);
    }
    const firstAnswer = submission.answers[0];
    if (typeof firstAnswer !== "object" || firstAnswer === null || Array.isArray(firstAnswer)) {
      throw new Error(`HSK practice submission ${submission.id} has invalid answer data.`);
    }
    const answerRecord = firstAnswer as Record<string, unknown>;
    const sectionIndex = answerRecord.sectionIndex;
    const sectionTitle = answerRecord.sectionTitle;
    if (typeof sectionIndex !== "number" || typeof sectionTitle !== "string") {
      throw new Error(`HSK practice submission ${submission.id} has invalid section metadata.`);
    }
    if (latestSubmissionBySection.has(sectionIndex)) continue;
    latestSubmissionBySection.set(sectionIndex, hskPracticeSubmissionViewSchema.parse({
      id: submission.id,
      sectionIndex,
      sectionTitle,
      status: submission.status,
      score: submission.score,
      maxScore: submission.maxScore,
      teacherComment: submission.teacherComment,
      answers: submission.answers,
    }));
  }

  return {
    level: course.level,
    index: lessonIndex,
    lesson,
    pinyin: parsedContent.P,
    progress,
    submissions: [...latestSubmissionBySection.values()],
  };
}
