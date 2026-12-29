import type { Prisma } from "@prisma/client";
import hsk1PracticeSource from "../content/hsk1-practice.json";
import hsk2PracticeSource from "../content/hsk2-practice.json";
import hsk3PracticeSource from "../content/hsk3-practice.json";
import hsk4PracticeSource from "../content/hsk4-practice.json";
import {
  getHskPracticeCourse,
  hskPracticeAdminLessonSchema,
  hskPracticeContentSchema,
  hskPracticeLessonSchema,
  hskPracticePinyinSchema,
  hskPracticeProgressSchema,
  hskPracticeSubmissionViewSchema,
  isHskPracticeCourseCode,
  isHskPracticeProgressWithinLessonCount,
  type HskPracticeCourseCode,
  type HskPracticeLesson,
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

const SECTION_TYPE_TO_DB = {
  mc: "MC",
  sel: "SEL",
  ord: "ORD",
  qa: "QA",
  nghe: "NGHE",
} as const;

const DB_TO_SECTION_TYPE = {
  MC: "mc",
  SEL: "sel",
  ORD: "ord",
  QA: "qa",
  NGHE: "nghe",
} as const;

export class HskPracticeAdminValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HskPracticeAdminValidationError";
  }
}

function toJsonInput(value: unknown): Prisma.InputJsonValue {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) throw new Error("Cannot store undefined HSK practice data.");
  return JSON.parse(serialized) as Prisma.InputJsonValue;
}

function getRecordId(courseCode: string, lessonIndex: number) {
  return `${courseCode}:lesson:${lessonIndex}`;
}

function getSectionId(courseCode: string, lessonIndex: number, sectionIndex: number) {
  return `${getRecordId(courseCode, lessonIndex)}:section:${sectionIndex}`;
}

function getQuestionId(courseCode: string, lessonIndex: number, sectionIndex: number, questionIndex: number) {
  return `${getSectionId(courseCode, lessonIndex, sectionIndex)}:question:${questionIndex}`;
}

function isUniqueConstraintError(error: unknown) {
  return typeof error === "object"
    && error !== null
    && "code" in error
    && error.code === "P2002";
}

export function buildHskPracticeSectionRows(courseCode: string, lessonIndex: number, lesson: HskPracticeLesson) {
  const sections: Array<{
    id: string;
    lessonId: string;
    type: keyof typeof DB_TO_SECTION_TYPE;
    title: string;
    order: number;
    settings: Prisma.InputJsonValue;
  }> = [];
  const questions: Array<{
    id: string;
    sectionId: string;
    type: keyof typeof DB_TO_SECTION_TYPE;
    order: number;
    content: Prisma.InputJsonValue;
  }> = [];

  lesson.s.forEach((section, sectionIndex) => {
    const type = SECTION_TYPE_TO_DB[section.t];
    const { t: _type, h: _title, items, ...settings } = section;
    const sectionId = getSectionId(courseCode, lessonIndex, sectionIndex);
    sections.push({
      id: sectionId,
      lessonId: getRecordId(courseCode, lessonIndex),
      type,
      title: section.h,
      order: sectionIndex,
      settings: toJsonInput(settings),
    });
    items.forEach((item, questionIndex) => {
      questions.push({
        id: getQuestionId(courseCode, lessonIndex, sectionIndex, questionIndex),
        sectionId,
        type,
        order: questionIndex,
        content: toJsonInput(item),
      });
    });
  });

  return { sections, questions };
}

async function ensureCourseIsStored(courseCode: HskPracticeCourseCode) {
  const existing = await prisma.hskPracticeCourse.findUnique({
    where: { courseCode },
    select: { courseCode: true },
  });
  if (existing) return;

  const legacyContent = await prisma.hskPracticeContent.findUnique({
    where: { id: CONTENT_IDS[courseCode] },
    select: { content: true },
  });
  const content = hskPracticeContentSchema.parse(
    legacyContent?.content ?? PRACTICE_SOURCES[courseCode],
  );
  const course = getHskPracticeCourse(courseCode);
  if (!course || content.L.length !== course.lessonCount) {
    throw new Error(`HSK practice source for ${courseCode} has an unexpected number of lessons.`);
  }

  const lessonRows = content.L.map((lesson, lessonIndex) => ({
    id: getRecordId(courseCode, lessonIndex),
    courseCode,
    lessonIndex,
    title: lesson.t,
    translation: lesson.vi,
    vocabulary: toJsonInput(lesson.V),
  }));
  const lessonSections = content.L.map((lesson, lessonIndex) =>
    buildHskPracticeSectionRows(courseCode, lessonIndex, lesson),
  );
  const sectionRows = lessonSections.flatMap(({ sections }) => sections);
  const questionRows = lessonSections.flatMap(({ questions }) => questions);

  try {
    await prisma.$transaction(async (transaction) => {
      if (await transaction.hskPracticeCourse.findUnique({ where: { courseCode }, select: { courseCode: true } })) {
        return;
      }
      await transaction.hskPracticeCourse.create({
        data: { courseCode, pinyin: toJsonInput(content.P) },
      });
      await transaction.hskPracticeLesson.createMany({ data: lessonRows });
      await transaction.hskPracticeSection.createMany({ data: sectionRows });
      await transaction.hskPracticeQuestion.createMany({ data: questionRows });
    });
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    const courseAfterFailure = await prisma.hskPracticeCourse.findUnique({
      where: { courseCode },
      select: { courseCode: true },
    });
    if (!courseAfterFailure) throw error;
  }
}

async function readCourseContent(courseCode: HskPracticeCourseCode) {
  await ensureCourseIsStored(courseCode);
  const storedCourse = await prisma.hskPracticeCourse.findUnique({
    where: { courseCode },
    include: {
      lessons: {
        orderBy: { lessonIndex: "asc" },
        include: {
          sections: {
            orderBy: { order: "asc" },
            include: { questions: { orderBy: { order: "asc" } } },
          },
        },
      },
    },
  });
  if (!storedCourse) throw new Error(`HSK practice course ${courseCode} was not stored.`);

  const lessons = storedCourse.lessons.map((lesson) => hskPracticeLessonSchema.parse({
    t: lesson.title,
    vi: lesson.translation,
    V: lesson.vocabulary,
    s: lesson.sections.map((section) => {
      const settings = section.settings;
      if (typeof settings !== "object" || settings === null || Array.isArray(settings)) {
        throw new Error(`HSK practice section ${section.id} has invalid settings.`);
      }
      return {
        ...settings,
        t: DB_TO_SECTION_TYPE[section.type],
        h: section.title,
        items: section.questions.map((question) => question.content),
      };
    }),
  }));

  const content = hskPracticeContentSchema.parse({
    L: lessons,
    P: hskPracticePinyinSchema.parse(storedCourse.pinyin),
  });
  const course = getHskPracticeCourse(courseCode);
  if (!course || content.L.length !== course.lessonCount) {
    throw new Error(`HSK ${course?.level ?? "practice"} content has ${content.L.length} lessons; expected ${course?.lessonCount ?? "a valid count"}.`);
  }
  return content;
}

export async function getHskPracticeAdminData(courseCode: string, lessonIndex: number) {
  if (!isHskPracticeCourseCode(courseCode)) {
    throw new Error(`Unsupported HSK practice course ${courseCode}.`);
  }
  const course = getHskPracticeCourse(courseCode);
  if (!course || lessonIndex < 0 || lessonIndex >= course.lessonCount) {
    throw new Error(`Invalid HSK practice lesson index ${lessonIndex} for ${courseCode}.`);
  }
  const content = await readCourseContent(courseCode);
  const lesson = content.L[lessonIndex];
  if (!lesson) throw new Error(`HSK practice content is missing lesson ${lessonIndex + 1}.`);
  return { courseCode, lessonIndex, level: course.level, lesson, pinyin: content.P };
}

export async function saveHskPracticeAdminLesson(
  courseCode: string,
  lessonIndex: number,
  lessonInput: unknown,
  pinyinInput: unknown,
) {
  if (!isHskPracticeCourseCode(courseCode)) {
    throw new Error(`Unsupported HSK practice course ${courseCode}.`);
  }
  const course = getHskPracticeCourse(courseCode);
  if (!course || lessonIndex < 0 || lessonIndex >= course.lessonCount) {
    throw new Error(`Invalid HSK practice lesson index ${lessonIndex} for ${courseCode}.`);
  }
  const parsedLesson = hskPracticeAdminLessonSchema.safeParse(lessonInput);
  if (!parsedLesson.success) {
    throw new HskPracticeAdminValidationError("Lesson content has an invalid structure.");
  }
  const parsedPinyin = hskPracticePinyinSchema.safeParse(pinyinInput);
  if (!parsedPinyin.success) {
    throw new HskPracticeAdminValidationError("Pinyin data has an invalid structure.");
  }
  const lesson = parsedLesson.data;
  const pinyin = parsedPinyin.data;
  await ensureCourseIsStored(courseCode);

  const lessonId = getRecordId(courseCode, lessonIndex);
  const { sections, questions } = buildHskPracticeSectionRows(courseCode, lessonIndex, lesson);
  await prisma.$transaction(async (transaction) => {
    await transaction.hskPracticeCourse.update({
      where: { courseCode },
      data: { pinyin: toJsonInput(pinyin) },
    });
    await transaction.hskPracticeLesson.update({
      where: { id: lessonId },
      data: {
        title: lesson.t,
        translation: lesson.vi,
        vocabulary: toJsonInput(lesson.V),
      },
    });
    await transaction.hskPracticeSection.deleteMany({ where: { lessonId } });
    if (sections.length > 0) await transaction.hskPracticeSection.createMany({ data: sections });
    if (questions.length > 0) await transaction.hskPracticeQuestion.createMany({ data: questions });
  });
}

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
    readCourseContent(courseCode),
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
  const lesson = content.L[lessonIndex];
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
    pinyin: content.P,
    progress,
    submissions: [...latestSubmissionBySection.values()],
  };
}
