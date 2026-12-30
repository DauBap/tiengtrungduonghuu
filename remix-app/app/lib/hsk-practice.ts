import { z } from "zod";

const flagSchema = z.union([z.boolean(), z.literal(0), z.literal(1)])
  .transform((value) => value === true || value === 1)
  .optional();

const practiceItemSchema = z.object({
  q: z.string().optional(),
  vi: z.string().optional(),
  o: z.array(z.string()).optional(),
  bk: z.array(z.string()).optional(),
  a: z.unknown().optional(),
  e: z.string().optional(),
  m: z.string().optional(),
  w: z.array(z.string()).optional(),
  ok: z.unknown().optional(),
  cue: z.string().optional(),
  img: z.string().optional(),
  alt: z.string().optional(),
  np: flagSchema,
}).passthrough();

export const hskPracticeSectionSchema = z.object({
  t: z.enum(["mc", "sel", "ord", "qa", "nghe"]),
  h: z.string(),
  items: z.array(practiceItemSchema),
  bank: z.array(z.string()).optional(),
  abc: flagSchema,
  big: flagSchema,
  pics: flagSchema,
  g: z.number().optional(),
  d: z.array(z.tuple([z.string(), z.string()])).optional(),
}).passthrough();

export const hskPracticeLessonSchema = z.object({
  t: z.string(),
  vi: z.string(),
  V: z.array(z.tuple([z.string(), z.string(), z.string()])),
  s: z.array(hskPracticeSectionSchema),
}).passthrough();

export const hskPracticeAdminLessonSchema = hskPracticeLessonSchema.superRefine((lesson, context) => {
  lesson.s.forEach((section, sectionIndex) => {
    section.items.forEach((question, questionIndex) => {
      const path = ["s", sectionIndex, "items", questionIndex];
      if (section.t === "mc" || section.t === "nghe") {
        if (
          !Array.isArray(question.o)
          || question.o.length < 2
          || question.o.some((option) => !option.trim())
          || typeof question.a !== "number"
          || !Number.isInteger(question.a)
          || question.a < 0
          || question.a >= question.o.length
        ) {
          context.addIssue({
            code: "custom",
            path,
            message: "Add at least two answer options and select a valid correct answer.",
          });
        }
      } else if (section.t === "sel") {
        if (
          !Array.isArray(question.a)
          || !question.a.every((answers) =>
            Array.isArray(answers)
            && answers.length > 0
            && answers.every((answer) => typeof answer === "string" && answer.trim().length > 0),
          )
        ) {
          context.addIssue({
            code: "custom",
            path,
            message: "Add at least one accepted answer for each blank.",
          });
        }
      } else if (section.t === "ord") {
        if (
          !Array.isArray(question.w)
          || question.w.length === 0
          || !question.w.every((word) => typeof word === "string" && word.trim().length > 0)
          || !Array.isArray(question.ok)
          || question.ok.length === 0
          || !question.ok.every((answer) => typeof answer === "string" && answer.trim().length > 0)
        ) {
          context.addIssue({
            code: "custom",
            path,
            message: "Add word choices and at least one accepted sentence.",
          });
        }
      }
    });
  });
});

export const hskPracticeContentSchema = z.object({
  L: z.array(hskPracticeLessonSchema).min(15).max(20),
  P: z.record(z.string(), z.string()),
}).passthrough();

export const hskPracticePinyinSchema = z.record(z.string(), z.string());

const lessonStateSchema = z.object({
  a: z.record(
    z.string().regex(/^\d{1,2}-\d{1,3}-(?:\d{1,3}|t)$/),
    z.string().max(5_000),
  ).refine((answers) => Object.keys(answers).length <= 200),
  done: z.boolean(),
}).strict();

export const hskPracticeProgressSchema = z.object({
  name: z.string().max(120),
  cur: z.number().int().min(0).max(19),
  l: z.record(
    z.string().regex(/^(?:[0-9]|1[0-9])$/),
    lessonStateSchema,
  ).refine((lessons) => Object.keys(lessons).length <= 20),
  py: z.boolean(),
}).strict();

export const hskPracticeSaveSchema = z.object({
  courseId: z.string().min(1).max(80),
  lessonId: z.string().min(1).max(80),
  progress: hskPracticeProgressSchema,
}).strict();

export const hskPracticeWrittenSubmitSchema = z.object({
  intent: z.literal("submit-written"),
  courseId: z.string().min(1).max(80),
  lessonId: z.string().min(1).max(80),
  sectionIndex: z.number().int().min(0).max(100),
  answers: z.array(z.string().max(5_000)).min(1).max(100),
}).strict();

export const hskPracticeSubmissionViewSchema = z.object({
  id: z.string(),
  sectionIndex: z.number().int().min(0).max(100),
  sectionTitle: z.string(),
  status: z.enum(["SUBMITTED", "GRADED"]),
  score: z.number().nullable(),
  maxScore: z.number().positive(),
  teacherComment: z.string(),
  answers: z.array(z.object({
    questionId: z.string(),
    prompt: z.string(),
    sampleAnswer: z.string(),
    answer: z.string(),
    teacherComment: z.string().optional(),
    teacherCorrect: z.boolean().optional(),
  }).passthrough()),
}).strict();

export type HskPracticeCourseCode = "HSK1-3.0" | "HSK2-3.0" | "HSK3-3.0" | "HSK4-3.0";
export type HskPracticeProgress = z.infer<typeof hskPracticeProgressSchema>;
export type HskPracticeLesson = z.infer<typeof hskPracticeLessonSchema>;
export type HskPracticeSection = z.infer<typeof hskPracticeSectionSchema>;
export type HskPracticeItem = z.infer<typeof practiceItemSchema>;
export type HskPracticeSubmissionView = z.infer<typeof hskPracticeSubmissionViewSchema>;

export function getHskPracticePrompt(item: Pick<HskPracticeItem, "q" | "vi">) {
  const question = item.q?.trim() ?? "";
  const supportingText = item.vi?.trim() ?? "";
  if (!question && !supportingText) return null;

  return {
    text: question || supportingText,
    showPinyin: Boolean(question),
    supportingText: question ? supportingText || null : null,
  };
}

export function getHskPracticeOptions(
  section: Pick<HskPracticeSection, "bank">,
  item: Pick<HskPracticeItem, "bk">,
) {
  return item.bk?.length ? item.bk : section.bank ?? [];
}

export function getHskPracticeSlotFeedback(
  section: HskPracticeSection,
  item: HskPracticeItem,
  slotIndex: number,
  answer: string,
) {
  if (!answer) return null;

  if (section.t === "mc" || section.t === "nghe") {
    if (slotIndex !== 0 || typeof item.a !== "number") return null;
    return {
      correct: answer === String(item.a),
      expectedAnswer: item.o?.[item.a] ?? "",
    };
  }

  if (section.t === "sel") {
    if (!Array.isArray(item.a)) return null;
    const accepted = item.a[slotIndex];
    if (!Array.isArray(accepted) || accepted.some((value) => typeof value !== "string")) {
      throw new Error("HSK fill-in answer data is invalid.");
    }
    return {
      correct: accepted.includes(answer),
      expectedAnswer: accepted[0] ?? "",
    };
  }

  if (section.t === "ord") {
    const selectedWords = answer.split(",").map((index) => item.w?.[Number(index)] ?? "");
    if (!item.w || selectedWords.length !== item.w.length || selectedWords.some((word) => !word)) {
      return null;
    }
    const orderedAnswer = selectedWords.join("");
    const expectedAnswers = Array.isArray(item.ok)
      ? item.ok.filter((value): value is string => typeof value === "string")
      : [];
    return {
      correct: expectedAnswers.includes(orderedAnswer),
      expectedAnswer: expectedAnswers[0] ?? "",
    };
  }

  return null;
}

export const HSK_PRACTICE_COURSES: Record<HskPracticeCourseCode, { level: number; lessonCount: number }> = {
  "HSK1-3.0": { level: 1, lessonCount: 15 },
  "HSK2-3.0": { level: 2, lessonCount: 15 },
  "HSK3-3.0": { level: 3, lessonCount: 18 },
  "HSK4-3.0": { level: 4, lessonCount: 20 },
};

export function isHskPracticeCourseCode(courseCode: string): courseCode is HskPracticeCourseCode {
  return Object.prototype.hasOwnProperty.call(HSK_PRACTICE_COURSES, courseCode);
}

export function getHskPracticeCourse(courseCode: string) {
  return isHskPracticeCourseCode(courseCode)
    ? HSK_PRACTICE_COURSES[courseCode]
    : null;
}

export function getHskPracticeIndex(courseCode: string, lessonNumber: number) {
  const course = getHskPracticeCourse(courseCode);
  if (!course || !Number.isInteger(lessonNumber) || lessonNumber < 1 || lessonNumber > course.lessonCount) {
    return null;
  }
  return lessonNumber - 1;
}

export function isHskPracticeProgressWithinLessonCount(progress: HskPracticeProgress, lessonCount: number) {
  return progress.cur < lessonCount
    && Object.keys(progress.l).every((lessonIndex) => Number(lessonIndex) < lessonCount);
}

export function getHskPracticeTabState(progress: HskPracticeProgress, lessonIndex: number) {
  const lesson = progress.l[String(lessonIndex)];
  if (lesson?.done) return "COMPLETED" as const;
  if (lesson && Object.keys(lesson.a).length > 0) return "IN_PROGRESS" as const;
  return "NOT_STARTED" as const;
}
