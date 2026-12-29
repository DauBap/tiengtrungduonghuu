import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useLocation, useNavigate, useRevalidator } from "react-router";
import { useEffect, useRef, useState } from "react";
import { requireRole } from "~/lib/session.server";
import { computeTrackedCourseProgress, getTeacherCourses } from "~/lib/db.server";
import { formatSchedule, formatNextClass, getNextClassTime, getVietnameseDateString } from "~/lib/schedule-utils";
import { AppShell } from "~/components/layout/app-shell";
import { useModalScrollLock } from "~/components/common/use-modal-scroll-lock";
import { SearchableDropdown } from "~/components/common/searchable-dropdown";
import { QuestionResultFilter } from "~/components/common/question-result-filter";
import { Card, CardContent } from "~/components/ui/card";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Copy,
  Layers,
  Loader2,
  MessageCircle,
  Plus,
  TrendingUp,
  TriangleAlert,
  Trophy,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { prisma } from "~/lib/prisma.server";
import { LESSON_TAB_KEYS } from "~/lib/lesson-tab-progress";
import { getHskPracticeIndex } from "~/lib/hsk-practice";
import {
  getGrammarActivityProgress,
  getBestScoreAttempt,
  getLessonProgress,
  getLessonScriptProgress,
  isLessonProgressGreen,
  type GrammarAttemptProgress,
  type GrammarQuestionGroup,
} from "~/lib/lesson-progress-summary";
import {
  GRAMMAR_QUESTION_META,
  parseGrammarQuestionType,
  type GrammarQuestionType,
  type TeacherGrammarGrade,
} from "~/lib/grammar";
import { suggestTranslationAnswerCorrect } from "~/lib/translation-answer";
import { isReviewAnswerCorrect } from "~/lib/review-answer";
import {
  comparePronunciationPinyin,
  getPronunciationReferencePinyin,
  toPinyinText,
} from "~/lib/pronunciation";
import { aggregatePhoneticsSections, getBestPhoneticsSectionAttempts, type PhoneticsReviewResult } from "~/lib/phonetics";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Input } from "~/components/ui/input";
import type { action as courseItemProgressAction, loader as courseItemProgressLoader } from "./teacher.courses.$courseId.progress.$type.$itemId";
import type { loader as mockExamAttemptLoader } from "./teacher.courses.$courseId.progress.mock-exams.$itemId.students.$studentId.attempts.$attemptId";

const DASHBOARD_ACTIVITIES = [
  { tab: "FLASHCARD", label: "Flashcard" },
  { tab: "LISTENING", label: "Nghe câu" },
  { tab: "VOCABULARY", label: "Từ vựng" },
  { tab: "LESSON", label: "Bài khóa" },
  { tab: "PHONETICS", label: "Ngữ âm" },
  { tab: "VOCABULARY_TEST", label: "Ôn từ vựng" },
  { tab: "GRAMMAR", label: "Ngữ pháp" },
  { tab: "TRANSLATION", label: "Luyện dịch" },
  { tab: "HSK_PRACTICE", label: "Luyện tập HSK" },
  { tab: "WORKBOOK", label: "Sách bài tập" },
] as const;

type DashboardActivityTab = (typeof DASHBOARD_ACTIVITIES)[number]["tab"];
const STUDENT_ALWAYS_VISIBLE_ACTIVITIES: readonly DashboardActivityTab[] = [
  "FLASHCARD",
  "LISTENING",
  "VOCABULARY",
  "LESSON",
  "VOCABULARY_TEST",
];
const PROGRESS_STATUS_FILTERS = [
  { value: "all", label: "Tất cả", dotClassName: "" },
  { value: "green", label: "Xanh", dotClassName: "bg-emerald-500" },
  { value: "yellow", label: "Vàng", dotClassName: "bg-amber-500" },
  { value: "red", label: "Đỏ", dotClassName: "bg-rose-500" },
] as const;
type ProgressStatusFilter = (typeof PROGRESS_STATUS_FILTERS)[number]["value"];
type ProgressStatusColor = Exclude<ProgressStatusFilter, "all">;

type PendingGrammarAttempt = Awaited<ReturnType<typeof loader>>["classSummaries"][number]["pendingGrammarAttempts"][number];
type DashboardReviewItem = Extract<
  Awaited<ReturnType<typeof loader>>["classSummaries"][number]["courseItems"][number],
  { kind: "review" }
>;
type DashboardMockExamItem = Extract<
  Awaited<ReturnType<typeof loader>>["classSummaries"][number]["courseItems"][number],
  { kind: "mockExam" }
>;
type DashboardLessonActivity =
  Awaited<ReturnType<typeof loader>>["classSummaries"][number]["activityData"][number]["lessons"][number]["activities"][number];

interface GrammarAttemptData {
  course: { id: string; title: string };
  lesson: { id: string; title: string };
  student: { id: string; name: string | null; email: string };
  attempt: {
    id: string;
    sectionTitle: string;
    questionType: GrammarQuestionType | null;
    results: {
      id: string;
      prompt: string;
      type: GrammarQuestionType;
      given: string;
      givenTokens: string[] | null;
      correctAnswer: string;
      correct: boolean;
      autoCorrect: boolean;
      teacherFeedback: string;
      points: number;
      hint: string | null;
    }[];
  };
}

interface MockExamProgressDialogState {
  classId: string;
  mockExamId: string;
  mockExamTitle: string;
  studentId: string;
  studentName: string;
  attemptId: string;
}

interface AssessmentGradingDialogState {
  classId: string;
  courseId: string;
  assessmentId: string;
  studentId: string;
  attemptId: string;
}

interface DashboardWrongAnswer {
  prompt: string;
  full: string;
  given: string;
  correctAnswer: string;
  answerMode: "chinese" | "pinyin" | "plain";
  translation: string;
  groupLabel: string;
}

interface ActivityReviewDialogState {
  activityLabel: string;
  studentName: string;
  lessonTitle: string;
  correctCount: number;
  totalCount: number;
  wrongAnswers: DashboardWrongAnswer[];
}

interface ReviewProgressDialogState {
  classId: string;
  reviewId: string;
  reviewTitle: string;
  studentId: string;
  studentName: string;
}

interface LessonReviewDialogState {
  studentName: string;
  lessonTitle: string;
  scripts: {
    id: string;
    title: string;
    attempts: {
      id: string;
      scriptText: string;
      transcript: string;
      scriptPinyin: string;
      evaluation: string | null;
      score: number | null;
      completedAt: string;
    }[];
  }[];
}

interface WorkbookGradingData {
  course: { id: string; title: string };
  lesson: { id: string; title: string };
  student: { id: string; name: string | null; email: string };
  attempt: {
    blockTitle: string;
    results: {
      id: string;
      number: number;
      sectionTitle: string;
      prompt: string;
      passage: string;
      givenLabel: string;
      correctAnswer: string;
      teacherReviewPending: boolean;
    }[];
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["teacher"]);
  const searchParams = new URL(request.url).searchParams;
  const initialGradeAttemptId = searchParams.get("gradeAttemptId");
  const initialWorkbookAttemptId = searchParams.get("gradeWorkbookAttemptId");
  const initialTranslationSubmissionId = searchParams.get("gradeTranslationId");
  const myCourses = await getTeacherCourses(user.id);
  const myClasses = await prisma.class.findMany({
    where: { teacherId: user.id, completedAt: null },
    include: {
      course: { select: { id: true, title: true, code: true, hskLevel: true, description: true, order: true } },
      enrollments: {
        include: {
          user: { select: { id: true, name: true, email: true, phone: true } },
        },
      },
    },
    orderBy: [{ course: { order: "asc" } }, { name: "asc" }],
  });

  const assignedCourseIds = [...new Set(myClasses.map((cls) => cls.courseId))];
  const assignedStudentIds = [...new Set(myClasses.flatMap((cls) => cls.enrollments.map((item) => item.userId)))];
  const [translationSubmissions, initialTranslationSubmission] = await Promise.all([
    prisma.translationSubmission.findMany({
      where: {
        lesson: { courseId: { in: assignedCourseIds } },
        studentId: { in: assignedStudentIds },
      },
      orderBy: { submittedAt: "desc" },
      include: {
        student: { select: { id: true, name: true, email: true } },
        lesson: { select: { id: true, title: true, courseId: true, course: { select: { title: true } } } },
        teacher: { select: { name: true } },
      },
    }),
    initialTranslationSubmissionId
      ? prisma.translationSubmission.findFirst({
          where: {
            id: initialTranslationSubmissionId,
            lesson: { courseId: { in: assignedCourseIds } },
            studentId: { in: assignedStudentIds },
          },
          include: {
            student: { select: { id: true, name: true, email: true } },
            lesson: { select: { id: true, title: true, courseId: true } },
            teacher: { select: { name: true } },
          },
        })
      : Promise.resolve(null),
  ]);
  const allTranslationSubmissions = [
    ...translationSubmissions,
    ...(initialTranslationSubmission ? [initialTranslationSubmission] : []),
  ];
  const translationQuestionIds = [...new Set(allTranslationSubmissions.flatMap((submission) => (
    Array.isArray(submission.answers)
      ? submission.answers.flatMap((answer) => (
          isRecord(answer) && typeof answer.questionId === "string" ? [answer.questionId] : []
        ))
      : []
  )))];
  const currentAcceptedAnswers = translationQuestionIds.length > 0
    ? await prisma.translationQuestion.findMany({
        where: { id: { in: translationQuestionIds } },
        select: { id: true, acceptedAnswers: true },
      })
    : [];
  const acceptedAnswersByQuestionId = new Map(
    currentAcceptedAnswers.map((question) => [question.id, question.acceptedAnswers]),
  );
  const includeAcceptedAnswers = <T extends { answers: unknown }>(submission: T) => ({
    ...submission,
    answers: Array.isArray(submission.answers)
      ? submission.answers.map((answer) => {
          if (!isRecord(answer)) return answer;
          const savedAcceptedAnswers = Array.isArray(answer.acceptedAnswers)
            ? answer.acceptedAnswers.filter((item): item is string => typeof item === "string")
            : [];
          const acceptedAnswers = savedAcceptedAnswers.length > 0
            ? savedAcceptedAnswers
            : acceptedAnswersByQuestionId.get(String(answer.questionId)) ?? [];
          return { ...answer, acceptedAnswers };
        })
      : submission.answers,
  });
  const submissionsWithAcceptedAnswers = translationSubmissions.map(includeAcceptedAnswers);
  const hskPracticeSubmissions = submissionsWithAcceptedAnswers.filter(
    (submission) => submission.source === "HSK_PRACTICE",
  );
  const translationSubmissionsWithAnswers = submissionsWithAcceptedAnswers.filter(
    (submission) => submission.source === "TRANSLATION",
  );
  const initialSubmissionWithAcceptedAnswers = initialTranslationSubmission
    ? includeAcceptedAnswers(initialTranslationSubmission)
    : null;
  let initialWorkbookTargetUrl: string | null = null;
  if (initialWorkbookAttemptId) {
    const candidate = await prisma.lessonTabAttempt.findFirst({
      where: { id: initialWorkbookAttemptId, tab: "WORKBOOK" },
      select: {
        id: true,
        userId: true,
        details: true,
        lesson: { select: { id: true, courseId: true } },
      },
    });
    const isAssignedStudent = candidate && myClasses.some((cls) =>
      cls.courseId === candidate.lesson.courseId
      && cls.enrollments.some((enrollment) => enrollment.userId === candidate.userId)
    );
    const details = isRecord(candidate?.details) ? candidate.details : {};
    const hasPendingQuestions = Array.isArray(details.results)
      && details.results.some((item) => isRecord(item) && item.teacherReviewPending === true);
    if (candidate && isAssignedStudent && details.reviewPending === true && hasPendingQuestions) {
      initialWorkbookTargetUrl = `/teacher/courses/${encodeURIComponent(candidate.lesson.courseId)}/lessons/${encodeURIComponent(candidate.lesson.id)}/students/${encodeURIComponent(candidate.userId)}/workbook-history/attempts/${encodeURIComponent(candidate.id)}`;
    }
  }

  const courseIds = [...new Set(myClasses.map((cls) => cls.courseId))];
  const [lessonCounts, lessonsByCourse, reviewSetsByCourse, mockExamsByCourse, assessmentsByCourse] = await Promise.all([
    Promise.all(courseIds.map(async (courseId) => [courseId, await prisma.lesson.count({ where: { courseId } })] as const)),
    Promise.all(courseIds.map(async (courseId) => {
      const lessons = await prisma.lesson.findMany({
        where: { courseId },
        select: {
          id: true,
          order: true,
          title: true,
          _count: {
            select: {
              content: true,
              grammarSections: true,
              phoneticsSections: true,
              audioScripts: true,
              translationQuestions: true,
            },
          },
          learningBlocks: { select: { type: true, required: true } },
        },
        orderBy: { order: "asc" },
      });
      return [courseId, lessons] as const;
    })),
    Promise.all(courseIds.map(async (courseId) => {
      const reviewSets = await prisma.courseReviewSet.findMany({
        where: { courseId },
        select: {
          id: true,
          order: true,
          title: true,
          subtitle: true,
          _count: { select: { questions: true } },
        },
        orderBy: { order: "asc" },
      });
      return [courseId, reviewSets] as const;
    })),
    Promise.all(courseIds.map(async (courseId) => {
      const mockExams = await prisma.mockExam.findMany({
        where: { courseId },
        select: {
          id: true,
          title: true,
          sections: { select: { _count: { select: { questions: true } } } },
        },
        orderBy: { createdAt: "asc" },
      });
      return [courseId, mockExams] as const;
    })),
    Promise.all(courseIds.map(async (courseId) => {
      const assessments = await prisma.courseAssessment.findMany({
        where: { courseId, status: "PUBLISHED" },
        select: {
          id: true,
          title: true,
          order: true,
          sections: { select: { _count: { select: { questions: true } } } },
        },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      });
      return [courseId, assessments] as const;
    })),
  ]);
  const lessonCountByCourse = new Map(lessonCounts);
  const lessonMapByCourse = new Map(lessonsByCourse);
  const reviewSetMapByCourse = new Map(reviewSetsByCourse);
  const mockExamMapByCourse = new Map(mockExamsByCourse);
  const assessmentMapByCourse = new Map(assessmentsByCourse);
  const totalLessons = myCourses.reduce((sum, course) => sum + (lessonCountByCourse.get(course.id) ?? 0), 0);
  const totalStudents = myClasses.reduce((sum, cls) => sum + cls.enrollments.length, 0);

  const [leaderboardEnrollments, leaderboardStudySessions] = courseIds.length > 0
    ? await Promise.all([
        prisma.enrollment.findMany({
          where: {
            courseId: { in: courseIds },
            user: { role: "student", isActive: true, deletedAt: null },
          },
          select: {
            userId: true,
            courseId: true,
            user: { select: { name: true } },
            class: { select: { id: true, name: true } },
          },
        }),
        prisma.courseStudySession.groupBy({
          by: ["courseId", "userId"],
          where: { courseId: { in: courseIds } },
          _sum: { totalSeconds: true },
          _count: { _all: true },
        }),
      ])
    : [[], []];
  const leaderboardStudyByEnrollment = new Map<string, { totalSeconds: number; visitCount: number }>();
  for (const session of leaderboardStudySessions) {
    leaderboardStudyByEnrollment.set(`${session.courseId}:${session.userId}`, {
      totalSeconds: session._sum.totalSeconds ?? 0,
      visitCount: session._count._all,
    });
  }

  const lessonIdsByCourse = new Map<string, string[]>();
  const courseIdByLessonId = new Map<string, string>();
  for (const [courseId, lessons] of lessonMapByCourse) {
    const lessonIds = lessons.map((lesson) => lesson.id);
    lessonIdsByCourse.set(courseId, lessonIds);
    for (const lessonId of lessonIds) courseIdByLessonId.set(lessonId, courseId);
  }
  const leaderboardProgressByEnrollment = new Map<string, {
    lessonId: string;
    tab: string;
    completed: boolean;
    attempts: { passed: boolean | null }[];
  }[]>();
  const leaderboardStudentIds = [...new Set(leaderboardEnrollments.map((enrollment) => enrollment.userId))];
  const leaderboardLessonIds = [...courseIdByLessonId.keys()];
  const progressBatchSize = 100;
  for (let offset = 0; offset < leaderboardStudentIds.length && leaderboardLessonIds.length > 0; offset += progressBatchSize) {
    const progressRows = await prisma.lessonTabProgress.findMany({
      where: {
        userId: { in: leaderboardStudentIds.slice(offset, offset + progressBatchSize) },
        lessonId: { in: leaderboardLessonIds },
      },
      select: {
        userId: true,
        lessonId: true,
        tab: true,
        completed: true,
        attempts: {
          where: { tab: "VOCABULARY_TEST" },
          orderBy: { completedAt: "desc" },
          take: 1,
          select: { passed: true },
        },
      },
    });
    for (const progress of progressRows) {
      const courseId = courseIdByLessonId.get(progress.lessonId);
      if (!courseId) continue;
      const key = `${courseId}:${progress.userId}`;
      const rows = leaderboardProgressByEnrollment.get(key) ?? [];
      rows.push(progress);
      leaderboardProgressByEnrollment.set(key, rows);
    }
  }

  const teacherClassIds = new Set(myClasses.map((cls) => cls.id));
  const courseTitleById = new Map<string, string>();
  for (const cls of myClasses) courseTitleById.set(cls.courseId, cls.course.title);
  const leaderboardEnrollmentsByClass = new Map<string, Array<(typeof leaderboardEnrollments)[number]>>();
  for (const enrollment of leaderboardEnrollments) {
    if (!enrollment.class) continue;
    const rows = leaderboardEnrollmentsByClass.get(enrollment.class.id) ?? [];
    rows.push(enrollment);
    leaderboardEnrollmentsByClass.set(enrollment.class.id, rows);
  }
  const classLeaderboards = Array.from(leaderboardEnrollmentsByClass, ([classId, enrollments]) => ({
    id: classId,
    className: enrollments[0].class!.name,
    title: courseTitleById.get(enrollments[0].courseId) ?? "",
    isMyClass: teacherClassIds.has(classId),
    students: enrollments
      .map((enrollment) => ({
        userId: enrollment.userId,
        name: enrollment.user.name || "Học viên",
        progressPercent: computeTrackedCourseProgress(
          lessonIdsByCourse.get(enrollment.courseId) ?? [],
          leaderboardProgressByEnrollment.get(`${enrollment.courseId}:${enrollment.userId}`) ?? [],
        ),
        ...(leaderboardStudyByEnrollment.get(`${enrollment.courseId}:${enrollment.userId}`) ?? { totalSeconds: 0, visitCount: 0 }),
      }))
      .sort((left, right) =>
        right.progressPercent - left.progressPercent
        || right.totalSeconds - left.totalSeconds
        || right.visitCount - left.visitCount
        || left.name.localeCompare(right.name, "vi")
      ),
  })).sort((left, right) =>
    Number(right.isMyClass) - Number(left.isMyClass)
    || left.className.localeCompare(right.className, "vi")
    || left.title.localeCompare(right.title, "vi")
  );

  const classSummaries = await Promise.all(myClasses.map(async (cls) => {
    const courseLessons = lessonMapByCourse.get(cls.courseId) ?? [];
    const courseReviewSets = reviewSetMapByCourse.get(cls.courseId) ?? [];
    const courseMockExams = mockExamMapByCourse.get(cls.courseId) ?? [];
    const courseAssessments = assessmentMapByCourse.get(cls.courseId) ?? [];
    const lessonIds = courseLessons.map((lesson) => lesson.id);
    const reviewSetIds = courseReviewSets.map((reviewSet) => reviewSet.id);
    const mockExamIds = courseMockExams.map((mockExam) => mockExam.id);
    const assessmentIds = courseAssessments.map((assessment) => assessment.id);
    const userIds = cls.enrollments.map((enrollment) => enrollment.userId);
    const [progressRows, lessonAudioScripts, pronunciationAssessments, lessonAttempts, phoneticsSections, phoneticsAttempts, grammarAttempts, grammarAutoAttempts, grammarQuestionRows, reviewAttempts, mockExamAttempts, workbookPendingAttempts, vocabularyTestAttempts, assessmentAttempts] = (lessonIds.length > 0 || reviewSetIds.length > 0 || mockExamIds.length > 0 || assessmentIds.length > 0) && userIds.length > 0
      ? await Promise.all([
          lessonIds.length > 0 ? prisma.lessonTabProgress.findMany({
            where: {
              lessonId: { in: lessonIds },
              userId: { in: userIds },
            },
            select: {
              userId: true,
              lessonId: true,
              tab: true,
              state: true,
              completed: true,
              opened: true,
              percent: true,
              currentScore: true,
              bestScore: true,
              lastAttemptAt: true,
              updatedAt: true,
              attempts: {
                where: { tab: { in: [...LESSON_TAB_KEYS] } },
                orderBy: { completedAt: "desc" },
                take: 1,
                select: {
                  score: true,
                  passed: true,
                  completedAt: true,
                  correctCount: true,
                  totalCount: true,
                  details: true,
                },
              },
            },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.lessonAudioScript.findMany({
            where: { lessonId: { in: lessonIds } },
            select: {
              id: true,
              lessonId: true,
              speakers: {
                orderBy: { order: "asc" },
                select: { chinese: true, pinyin: true },
              },
            },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.pronunciationAssessment.findMany({
            where: {
              userId: { in: userIds },
              lessonAudioScript: { lessonId: { in: lessonIds } },
            },
            select: {
              userId: true,
              lessonAudioScriptId: true,
              score: true,
            },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.lessonTabAttempt.findMany({
            where: {
              lessonId: { in: lessonIds },
              userId: { in: userIds },
              tab: "LESSON",
            },
            select: {
              id: true,
              userId: true,
              lessonId: true,
              score: true,
              completedAt: true,
              details: true,
            },
            orderBy: { completedAt: "desc" },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.phoneticsSection.findMany({
            where: { lessonId: { in: lessonIds }, questions: { some: {} } },
            select: {
              lessonId: true,
              sectionKey: true,
              title: true,
              _count: { select: { questions: true } },
            },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.lessonTabAttempt.findMany({
            where: {
              lessonId: { in: lessonIds },
              userId: { in: userIds },
              tab: "PHONETICS",
              score: { not: null },
            },
            select: {
              userId: true,
              lessonId: true,
              mode: true,
              score: true,
              correctCount: true,
              completedAt: true,
              details: true,
            },
            orderBy: { completedAt: "desc" },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.lessonTabAttempt.findMany({
            where: {
              lessonId: { in: lessonIds },
              userId: { in: userIds },
              tab: "GRAMMAR",
              mode: "FILL",
            },
            select: {
              id: true,
              userId: true,
              lessonId: true,
              completedAt: true,
              details: true,
            },
            orderBy: { completedAt: "desc" },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.lessonTabAttempt.findMany({
            where: {
              lessonId: { in: lessonIds },
              userId: { in: userIds },
              tab: "GRAMMAR",
              mode: { in: ["SINGLE_CHOICE", "ARRANGE"] },
            },
            select: {
              userId: true,
              lessonId: true,
              mode: true,
              correctCount: true,
              totalCount: true,
              completedAt: true,
              details: true,
            },
            orderBy: { completedAt: "desc" },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.grammarQuestion.findMany({
            where: {
              section: { lessonId: { in: lessonIds } },
            },
            select: {
              sectionId: true,
              type: true,
              section: { select: { lessonId: true } },
            },
          }) : Promise.resolve([]),
          reviewSetIds.length > 0 ? prisma.courseReviewAttempt.findMany({
            where: {
              reviewSetId: { in: reviewSetIds },
              userId: { in: userIds },
            },
            select: {
              userId: true,
              reviewSetId: true,
              percentage: true,
              status: true,
              completedAt: true,
            },
            orderBy: { completedAt: "desc" },
          }) : Promise.resolve([]),
          mockExamIds.length > 0 ? prisma.mockExamAttempt.findMany({
            where: {
              mockExamId: { in: mockExamIds },
              userId: { in: userIds },
            },
            select: {
              id: true,
              userId: true,
              mockExamId: true,
              attemptNumber: true,
              status: true,
              percentage: true,
              passed: true,
              startedAt: true,
              submittedAt: true,
            },
            orderBy: { startedAt: "desc" },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.lessonTabAttempt.findMany({
            where: {
              lessonId: { in: lessonIds },
              userId: { in: userIds },
              tab: "WORKBOOK",
              details: { path: ["reviewPending"], equals: true },
            },
            select: {
              id: true,
              userId: true,
              lessonId: true,
              completedAt: true,
              details: true,
            },
            orderBy: { completedAt: "desc" },
          }) : Promise.resolve([]),
          lessonIds.length > 0 ? prisma.lessonTabAttempt.findMany({
            where: {
              lessonId: { in: lessonIds },
              userId: { in: userIds },
              tab: "VOCABULARY_TEST",
              score: { not: null },
            },
            select: {
              userId: true,
              lessonId: true,
              score: true,
              passed: true,
              completedAt: true,
              correctCount: true,
              totalCount: true,
              details: true,
            },
          }) : Promise.resolve([]),
          assessmentIds.length > 0 ? prisma.courseAssessmentAttempt.findMany({
            where: {
              assessmentId: { in: assessmentIds },
              userId: { in: userIds },
            },
            select: {
              id: true,
              userId: true,
              assessmentId: true,
              attemptNumber: true,
              status: true,
              pendingManualCount: true,
              percentage: true,
              passed: true,
              totalPoints: true,
              earnedPoints: true,
              startedAt: true,
              submittedAt: true,
            },
            orderBy: [{ startedAt: "desc" }, { attemptNumber: "desc" }],
          }) : Promise.resolve([]),
        ])
      : [[], [], [], [], [], [], [], [], [], [], [], [], [], []];

    const enrollmentsByUserId = new Map(cls.enrollments.map((enrollment) => [enrollment.userId, enrollment]));
    const lessonsById = new Map(courseLessons.map((lesson) => [lesson.id, lesson]));
    const pendingWorkbookAttemptByUserLesson = new Map<string, string>();
    for (const attempt of workbookPendingAttempts) {
      const details = isRecord(attempt.details) ? attempt.details : {};
      const hasPendingQuestions = Array.isArray(details.results)
        && details.results.some((result) => isRecord(result) && result.teacherReviewPending === true);
      if (!hasPendingQuestions) continue;
      const key = `${attempt.userId}:${attempt.lessonId}`;
      if (!pendingWorkbookAttemptByUserLesson.has(key)) {
        pendingWorkbookAttemptByUserLesson.set(key, attempt.id);
      }
    }
    const audioScriptIdsByLesson = new Map<string, string[]>();
    const audioScriptLessonById = new Map<string, string>();
    const audioScriptById = new Map(lessonAudioScripts.map((script) => [script.id, script]));
    for (const script of lessonAudioScripts) {
      const scriptIds = audioScriptIdsByLesson.get(script.lessonId) ?? [];
      scriptIds.push(script.id);
      audioScriptIdsByLesson.set(script.lessonId, scriptIds);
      audioScriptLessonById.set(script.id, script.lessonId);
    }
    const pronunciationScoresByUserLesson = new Map<string, { scriptId: string; score: number }[]>();
    for (const assessment of pronunciationAssessments) {
      const lessonId = audioScriptLessonById.get(assessment.lessonAudioScriptId);
      if (!lessonId) continue;
      const key = `${assessment.userId}:${lessonId}`;
      const attempts = pronunciationScoresByUserLesson.get(key) ?? [];
      attempts.push({ scriptId: assessment.lessonAudioScriptId, score: assessment.score });
      pronunciationScoresByUserLesson.set(key, attempts);
    }
    const phoneticsSectionsByLesson = new Map<string, { sectionId: number; totalCount: number; title: string }[]>();
    for (const section of phoneticsSections) {
      const sections = phoneticsSectionsByLesson.get(section.lessonId) ?? [];
      sections.push({
        sectionId: section.sectionKey,
        totalCount: section._count.questions,
        title: section.title,
      });
      phoneticsSectionsByLesson.set(section.lessonId, sections);
    }
    const grammarQuestionTotalsByLesson = new Map<string, number>();
    const grammarGroupsByLesson = new Map<string, GrammarQuestionGroup[]>();
    for (const question of grammarQuestionRows) {
      const groups = grammarGroupsByLesson.get(question.section.lessonId) ?? [];
      groups.push({ sectionId: question.sectionId, questionType: question.type });
      grammarGroupsByLesson.set(question.section.lessonId, groups);
      if (question.type === "SINGLE_CHOICE" || question.type === "ARRANGE") {
        grammarQuestionTotalsByLesson.set(
          question.section.lessonId,
          (grammarQuestionTotalsByLesson.get(question.section.lessonId) ?? 0) + 1,
        );
      }
    }
    const latestGrammarAttemptsBySectionType = new Map<string, (typeof grammarAutoAttempts)[number]>();
    for (const attempt of grammarAutoAttempts) {
      const details = isRecord(attempt.details) ? attempt.details : {};
      const questionType = details.questionType === "SINGLE_CHOICE" || details.questionType === "ARRANGE"
        ? details.questionType
        : attempt.mode;
      if (questionType !== "SINGLE_CHOICE" && questionType !== "ARRANGE") continue;
      const sectionId = typeof details.sectionId === "string" ? details.sectionId : "unknown-section";
      const key = `${attempt.userId}:${attempt.lessonId}:${sectionId}:${questionType}`;
      if (!latestGrammarAttemptsBySectionType.has(key)) {
        latestGrammarAttemptsBySectionType.set(key, attempt);
      }
    }
    const grammarSummaryByUserLesson = new Map<string, {
      lessonId: string;
      correctCount: number;
      totalCount: number;
    }>();
    for (const attempt of latestGrammarAttemptsBySectionType.values()) {
      const summaryKey = `${attempt.userId}:${attempt.lessonId}`;
      const summary = grammarSummaryByUserLesson.get(summaryKey) ?? {
        lessonId: attempt.lessonId,
        correctCount: 0,
        totalCount: 0,
      };
      summary.correctCount += attempt.correctCount ?? 0;
      summary.totalCount += attempt.totalCount ?? 0;
      grammarSummaryByUserLesson.set(summaryKey, summary);
    }
    for (const summary of grammarSummaryByUserLesson.values()) {
      summary.totalCount = grammarQuestionTotalsByLesson.get(summary.lessonId) ?? summary.totalCount;
      summary.correctCount = Math.min(summary.correctCount, summary.totalCount);
    }
    const grammarAttemptsByUserLesson = new Map<string, GrammarAttemptProgress[]>();
    for (const attempt of [...grammarAttempts, ...grammarAutoAttempts]) {
      const details = isRecord(attempt.details) ? attempt.details : {};
      const questionType = parseGrammarQuestionType(
        details.questionType ?? ("mode" in attempt ? attempt.mode : null),
      );
      if (typeof details.sectionId !== "string" || !questionType) continue;

      const key = `${attempt.userId}:${attempt.lessonId}`;
      const attempts = grammarAttemptsByUserLesson.get(key) ?? [];
      const teacherGrading = details.teacherGrading;
      attempts.push({
        sectionId: details.sectionId,
        questionType,
        completedAt: attempt.completedAt,
        reviewPending: details.reviewPending === true
          && !isRecord(teacherGrading),
      });
      grammarAttemptsByUserLesson.set(key, attempts);
    }
    const phoneticsAttemptsByUserLesson = new Map<string, {
      sectionId: number;
      score: number;
      correctCount: number;
      completedAt: Date;
      results: PhoneticsReviewResult[];
    }[]>();
    for (const attempt of phoneticsAttempts) {
      const details = isRecord(attempt.details) ? attempt.details : {};
      const sectionId = typeof details.sectionId === "number" ? details.sectionId : Number(attempt.mode);
      if (!Number.isInteger(sectionId) || attempt.score == null || attempt.correctCount == null) continue;
      const results = Array.isArray(details.results)
        ? details.results.flatMap((result): PhoneticsReviewResult[] => {
            if (!isRecord(result)) return [];
            return [{
              prompt: typeof result.prompt === "string" ? result.prompt : "Câu hỏi",
              full: typeof result.full === "string" ? result.full : "",
              given: typeof result.given === "string" ? result.given : "",
              correctAnswer: typeof result.correctAnswer === "string" ? result.correctAnswer : "",
              correct: result.correct === true,
            }];
          })
        : [];
      const key = `${attempt.userId}:${attempt.lessonId}`;
      const attempts = phoneticsAttemptsByUserLesson.get(key) ?? [];
      attempts.push({
        sectionId,
        score: attempt.score,
        correctCount: attempt.correctCount,
        completedAt: attempt.completedAt,
        results,
      });
      phoneticsAttemptsByUserLesson.set(key, attempts);
    }
    const pendingGrammarAttempts = grammarAttempts.flatMap((attempt) => {
      const details = isRecord(attempt.details) ? attempt.details : {};
      if (
        details.questionType !== "FILL"
        || details.reviewPending !== true
        || isRecord(details.teacherGrading)
      ) {
        return [];
      }

      const enrollment = enrollmentsByUserId.get(attempt.userId);
      const lesson = lessonsById.get(attempt.lessonId);
      if (!enrollment || !lesson) return [];

      return [{
        id: attempt.id,
        lessonId: attempt.lessonId,
        userId: attempt.userId,
        studentName: enrollment.user.name ?? enrollment.user.email,
        lessonTitle: lesson.title,
        sectionTitle: typeof details.sectionTitle === "string" ? details.sectionTitle : "Dịch câu",
        completedAt: attempt.completedAt.toISOString(),
      }];
    });

    const progressByKey = new Map(progressRows.map((row) => [`${row.userId}:${row.lessonId}:${row.tab}`, row]));
    const vocabularyTestAttemptsByUserLesson = new Map<
      string,
      (typeof vocabularyTestAttempts)[number][]
    >();
    for (const attempt of vocabularyTestAttempts) {
      const key = `${attempt.userId}:${attempt.lessonId}`;
      const attempts = vocabularyTestAttemptsByUserLesson.get(key) ?? [];
      attempts.push(attempt);
      vocabularyTestAttemptsByUserLesson.set(key, attempts);
    }
    const bestVocabularyTestAttemptByUserLesson = new Map(
      [...vocabularyTestAttemptsByUserLesson].map(([key, attempts]) => [
        key,
        getBestScoreAttempt(attempts),
      ]),
    );
    const reviewProgressByKey = new Map<string, (typeof reviewAttempts)[number]>();
    const reviewAttemptsByKey = new Map<string, typeof reviewAttempts>();
    for (const attempt of reviewAttempts) {
      const key = `${attempt.userId}:${attempt.reviewSetId}`;
      const attemptsForStudent = reviewAttemptsByKey.get(key) ?? [];
      attemptsForStudent.push(attempt);
      reviewAttemptsByKey.set(key, attemptsForStudent);
      if (!reviewProgressByKey.has(key)) reviewProgressByKey.set(key, attempt);
    }
    const mockExamProgressByKey = new Map<string, (typeof mockExamAttempts)[number]>();
    for (const attempt of mockExamAttempts) {
      const key = `${attempt.userId}:${attempt.mockExamId}`;
      if (!mockExamProgressByKey.has(key)) mockExamProgressByKey.set(key, attempt);
    }
    const assessmentAttemptsByUserAssessment = new Map<string, (typeof assessmentAttempts)[number][]>();
    for (const attempt of assessmentAttempts) {
      const key = `${attempt.userId}:${attempt.assessmentId}`;
      const attemptsForStudent = assessmentAttemptsByUserAssessment.get(key) ?? [];
      attemptsForStudent.push(attempt);
      assessmentAttemptsByUserAssessment.set(key, attemptsForStudent);
    }
    const lessons = courseLessons.map((lesson, index) => ({
      id: lesson.id,
      order: lesson.order,
      displayOrder: index + 1,
      title: lesson.title,
      availableActivities: {
        FLASHCARD: lesson.learningBlocks.some((block) => block.type === "FLASHCARD" && block.required),
        LISTENING: lesson.learningBlocks.some((block) => block.type === "LISTENING" && block.required),
        VOCABULARY: lesson._count.content > 0,
        LESSON: lesson._count.audioScripts > 0,
        PHONETICS: (phoneticsSectionsByLesson.get(lesson.id)?.length ?? 0) > 0,
        VOCABULARY_TEST: lesson._count.content > 0,
        GRAMMAR: lesson._count.grammarSections > 0,
        WORKBOOK: lesson.learningBlocks.some((block) => block.type === "WORKBOOK" && block.required),
        TRANSLATION: lesson._count.translationQuestions > 0,
        HSK_PRACTICE: getHskPracticeIndex(cls.course.code, index + 1) !== null,
      },
    }));
    const reviews = courseReviewSets.map((reviewSet, index) => ({
      id: reviewSet.id,
      order: reviewSet.order,
      label: `Ôn tập ${index + 1}`,
      title: reviewSet.title,
      subtitle: reviewSet.subtitle,
      questionCount: reviewSet._count.questions,
    }));
    const courseItems = [
      ...lessons.map((lesson) => ({ kind: "lesson" as const, ...lesson })),
      ...reviews.map((review) => ({ kind: "review" as const, ...review })),
      ...courseAssessments.map((assessment, index) => ({
        kind: "assessment" as const,
        id: assessment.id,
        order: assessment.order,
        label: `Đề kiểm tra ${index + 1}`,
        title: assessment.title,
        questionCount: assessment.sections.reduce((total, section) => total + section._count.questions, 0),
      })),
    ].sort((a, b) => a.order - b.order);
    const progressItems = [
      ...courseItems,
      ...courseMockExams.map((mockExam, index) => ({
        kind: "mockExam" as const,
        id: mockExam.id,
        label: `Thi thử ${index + 1}`,
        title: mockExam.title,
        questionCount: mockExam.sections.reduce((total, section) => total + section._count.questions, 0),
      })),
    ];
    const grammarProgressByUserLesson = new Map<string, ReturnType<typeof getGrammarActivityProgress>>();
    const activityData = cls.enrollments.map((enrollment) => {
      const lastActivityAt = progressRows
        .filter((row) => row.userId === enrollment.userId)
        .reduce<Date | null>((latest, row) => {
          const activityAt = row.lastAttemptAt ?? row.attempts[0]?.completedAt ?? row.updatedAt;
          return !latest || activityAt > latest ? activityAt : latest;
        }, null);
      const lastReviewActivityAt = reviewAttempts
        .filter((attempt) => attempt.userId === enrollment.userId)
        .reduce<Date | null>((latest, attempt) => (
          !latest || attempt.completedAt > latest ? attempt.completedAt : latest
        ), null);
      const lastMockExamActivityAt = mockExamAttempts
        .filter((attempt) => attempt.userId === enrollment.userId)
        .reduce<Date | null>((latest, attempt) => {
          const activityAt = attempt.submittedAt ?? attempt.startedAt;
          return !latest || activityAt > latest ? activityAt : latest;
        }, null);
      const lastAssessmentActivityAt = assessmentAttempts
        .filter((attempt) => attempt.userId === enrollment.userId)
        .reduce<Date | null>((latest, attempt) => {
          const activityAt = attempt.submittedAt ?? attempt.startedAt;
          return !latest || activityAt > latest ? activityAt : latest;
        }, null);
      const activityDates = [lastActivityAt, lastReviewActivityAt, lastMockExamActivityAt, lastAssessmentActivityAt]
        .filter((date): date is Date => date !== null);
      const latestActivityAt = activityDates.length > 0
        ? activityDates.reduce((latest, date) => date > latest ? date : latest)
        : null;
      const studentLessons = lessons.map((lesson) => {
        const lessonKey = `${enrollment.userId}:${lesson.id}`;
        const lessonScriptProgress = getLessonScriptProgress(
          audioScriptIdsByLesson.get(lesson.id) ?? [],
          pronunciationScoresByUserLesson.get(lessonKey) ?? [],
        );
        const grammarProgress = getGrammarActivityProgress(
          grammarGroupsByLesson.get(lesson.id) ?? [],
          grammarAttemptsByUserLesson.get(lessonKey) ?? [],
        );
        grammarProgressByUserLesson.set(lessonKey, grammarProgress);
        const lessonPhoneticsSections = phoneticsSectionsByLesson.get(lesson.id) ?? [];
        const lessonPhoneticsAttempts = phoneticsAttemptsByUserLesson.get(`${enrollment.userId}:${lesson.id}`) ?? [];
        const phoneticsSummary = aggregatePhoneticsSections(
          lessonPhoneticsSections,
          lessonPhoneticsAttempts,
        );
        const sectionTitles = new Map(lessonPhoneticsSections.map((section) => [section.sectionId, section.title]));
        const phoneticsWrongAnswers = getBestPhoneticsSectionAttempts(
          lessonPhoneticsSections,
          lessonPhoneticsAttempts,
        ).flatMap((attempt) => (attempt.results ?? [])
          .filter((result) => !result.correct)
          .map((result) => ({
            prompt: result.prompt,
            full: result.full,
            given: result.given,
            correctAnswer: result.correctAnswer,
            answerMode: "pinyin" as const,
            translation: "",
            groupLabel: sectionTitles.get(attempt.sectionId) ?? "Ngữ âm",
          })));
        return {
          id: lesson.id,
          order: lesson.order,
          displayOrder: lesson.displayOrder,
          title: lesson.title,
          lessonAttempts: lessonAttempts
            .filter((attempt) => attempt.userId === enrollment.userId && attempt.lessonId === lesson.id)
            .map((attempt) => {
              const details = isRecord(attempt.details) ? attempt.details : {};
              const audioScript = typeof details.lessonAudioScriptId === "string"
                ? audioScriptById.get(details.lessonAudioScriptId)
                : undefined;
              return {
                id: attempt.id,
                scriptId: typeof details.lessonAudioScriptId === "string"
                  ? details.lessonAudioScriptId
                  : typeof details.scriptTitle === "string"
                    ? details.scriptTitle
                    : "Bài khóa",
                scriptTitle: typeof details.scriptTitle === "string" ? details.scriptTitle : "Bài khóa",
                scriptText: typeof details.scriptText === "string" ? details.scriptText : "",
                transcript: typeof details.transcript === "string" ? details.transcript : "",
                scriptPinyin: audioScript ? getPronunciationReferencePinyin(audioScript.speakers) : "",
                evaluation: typeof details.evaluation === "string" ? details.evaluation : null,
                score: attempt.score,
                completedAt: attempt.completedAt.toISOString(),
              };
            }),
          activities: DASHBOARD_ACTIVITIES.map(({ tab }) => {
          const progress = progressByKey.get(`${enrollment.userId}:${lesson.id}:${tab}`);
          const attempt = tab === "VOCABULARY_TEST"
            ? bestVocabularyTestAttemptByUserLesson.get(`${enrollment.userId}:${lesson.id}`) ?? progress?.attempts[0]
            : progress?.attempts[0];
          const translationSubmission = tab === "TRANSLATION"
            ? translationSubmissionsWithAnswers.find((submission) =>
                submission.lesson.id === lesson.id && submission.student.id === enrollment.userId
              )
            : undefined;
          const studentLessonHskSubmissions = tab === "HSK_PRACTICE"
            ? hskPracticeSubmissions.filter((submission) =>
                submission.lesson.id === lesson.id && submission.student.id === enrollment.userId
              )
            : [];
          const hskPracticeSubmission = studentLessonHskSubmissions.find(
            (submission) => submission.status === "SUBMITTED",
          ) ?? studentLessonHskSubmissions[0];
          const gradedHskSubmissions = studentLessonHskSubmissions.filter(
            (submission) => submission.status === "GRADED",
          );
          const hskPracticeScore = gradedHskSubmissions.length > 0
            ? gradedHskSubmissions.reduce(
                (sum, submission) => sum + ((submission.score ?? 0) / Math.max(1, submission.maxScore)) * 100,
                0,
              ) / gradedHskSubmissions.length
            : null;
          const pendingWorkbookAttemptId = tab === "WORKBOOK"
            ? pendingWorkbookAttemptByUserLesson.get(`${enrollment.userId}:${lesson.id}`) ?? null
            : null;
          const grammarSummary = tab === "GRAMMAR"
            ? grammarSummaryByUserLesson.get(`${enrollment.userId}:${lesson.id}`)
            : undefined;
          const attemptDetails = isRecord(attempt?.details) ? attempt.details : {};
          const reviewableAttemptResults: DashboardWrongAnswer[] = tab === "GRAMMAR"
            ? (() => {
                const latestAttempts = new Map<string, { details: Record<string, unknown>; sectionTitle: string }>();
                for (const grammarAttempt of [...grammarAttempts, ...grammarAutoAttempts]) {
                  if (grammarAttempt.userId !== enrollment.userId || grammarAttempt.lessonId !== lesson.id) continue;
                  const details = isRecord(grammarAttempt.details) ? grammarAttempt.details : null;
                  if (!details) continue;
                  const sectionId = typeof details.sectionId === "string" ? details.sectionId : "legacy";
                  const questionType = typeof details.questionType === "string"
                    ? details.questionType
                    : "mode" in grammarAttempt && typeof grammarAttempt.mode === "string"
                      ? grammarAttempt.mode
                      : "";
                  if (!questionType) continue;
                  const key = `${sectionId}:${questionType}`;
                  if (!latestAttempts.has(key)) {
                    latestAttempts.set(key, {
                      details,
                      sectionTitle: typeof details.sectionTitle === "string" ? details.sectionTitle : "Ngữ pháp",
                    });
                  }
                }
                return [...latestAttempts.values()].flatMap(({ details, sectionTitle }): DashboardWrongAnswer[] => {
                  if (!Array.isArray(details.results)) return [];
                  return details.results.flatMap((result): DashboardWrongAnswer[] => {
                    if (!isRecord(result) || result.correct !== false) return [];
                    return [{
                      prompt: typeof result.prompt === "string" && result.prompt.trim()
                        ? result.prompt.trim()
                        : "Câu hỏi ngữ pháp",
                      full: "",
                      given: typeof result.given === "string"
                        ? result.given
                        : Array.isArray(result.givenTokens)
                          ? result.givenTokens.filter((token): token is string => typeof token === "string").join(" ")
                          : "",
                      correctAnswer: typeof result.correctAnswer === "string" ? result.correctAnswer : "",
                      answerMode: "plain",
                      translation: typeof result.hint === "string" ? result.hint : "",
                      groupLabel: sectionTitle,
                    }];
                  });
                });
              })()
            : (
              tab === "LISTENING" || tab === "VOCABULARY_TEST" || tab === "WORKBOOK"
            ) && Array.isArray(attemptDetails.results)
            ? attemptDetails.results.flatMap((result): DashboardWrongAnswer[] => {
                if (!isRecord(result) || result.correct !== false) return [];
                const isVocabularyTest = tab === "VOCABULARY_TEST";
                const isWorkbook = tab === "WORKBOOK";
                const questionNumber = typeof result.number === "number" ? `Câu ${result.number}` : "";
                const questionPrompt = typeof result.prompt === "string" ? result.prompt : "";
                return [{
                  prompt: [questionNumber, questionPrompt].filter(Boolean).join(": ") || "Câu hỏi",
                  full: typeof result.chinese === "string"
                    ? result.chinese
                    : isVocabularyTest && typeof result.prompt === "string"
                      ? result.prompt
                      : isWorkbook && typeof result.passage === "string"
                        ? result.passage
                      : "",
                  given: typeof result.givenLabel === "string"
                    ? result.givenLabel
                    : typeof result.given === "string"
                      ? result.given
                      : "",
                  correctAnswer: typeof result.correctAnswer === "string" ? result.correctAnswer : "",
                  answerMode: result.answerMode === "pinyin"
                    ? "pinyin"
                    : isVocabularyTest || isWorkbook
                      ? "plain"
                      : "chinese",
                  translation: typeof result.translation === "string" ? result.translation : "",
                  groupLabel: isWorkbook
                    ? typeof result.sectionTitle === "string" ? result.sectionTitle : "Sách bài tập"
                    : isVocabularyTest
                      ? typeof result.typeLabel === "string" ? result.typeLabel : "Ôn từ vựng"
                      : typeof attemptDetails.blockTitle === "string" ? attemptDetails.blockTitle : "Nghe câu",
                }];
              })
            : [];
          const available = lesson.availableActivities[tab];
          const completed = tab === "VOCABULARY_TEST"
            ? attempt?.passed === true
            : tab === "LESSON"
              ? lessonScriptProgress.completed
            : tab === "GRAMMAR"
              ? grammarProgress.completed
            : tab === "TRANSLATION"
              ? translationSubmission?.status === "GRADED"
            : tab === "HSK_PRACTICE"
              ? hskPracticeSubmission?.status === "GRADED"
              : progress?.completed === true;
          const hasStarted = Boolean(
            attempt
            || translationSubmission
            || hskPracticeSubmission
            || (tab === "LESSON" && lessonScriptProgress.started)
            || (tab === "GRAMMAR" && grammarProgress.hasStarted)
            || progress?.opened
            || progress?.state === "IN_PROGRESS"
            || (progress?.percent ?? 0) > 0,
          );
          const status = tab === "WORKBOOK" && pendingWorkbookAttemptId
            ? "waiting"
            : !available
            ? "unavailable"
            : tab === "GRAMMAR" && grammarProgress.waiting
              ? "waiting"
              : tab === "TRANSLATION" && translationSubmission?.status === "SUBMITTED"
                ? "waiting"
              : tab === "HSK_PRACTICE" && hskPracticeSubmission?.status === "SUBMITTED"
                ? "waiting"
              : completed
                ? "completed"
                : hasStarted
                  ? "partial"
                  : "missing";
          return {
            tab,
            status,
            score: Math.round(tab === "PHONETICS"
              ? phoneticsSummary.score
              : tab === "LESSON"
                ? lessonScriptProgress.score
                : tab === "TRANSLATION" && translationSubmission?.status === "GRADED"
                  ? ((translationSubmission.score ?? 0) / Math.max(1, translationSubmission.maxScore)) * 100
                : tab === "HSK_PRACTICE" && hskPracticeSubmission?.status === "GRADED"
                  ? hskPracticeScore ?? 0
                : grammarSummary && grammarSummary.totalCount > 0
                  ? (grammarSummary.correctCount / grammarSummary.totalCount) * 100
                  : attempt?.score ?? progress?.currentScore ?? progress?.bestScore ?? progress?.percent ?? 0),
            useScoreWhenPartial: tab === "PHONETICS" || tab === "LESSON",
            percent: tab === "GRAMMAR"
              ? grammarProgress.percent
              : tab === "LESSON"
                ? lessonScriptProgress.score
                : Math.max(0, Math.min(100, Math.round(progress?.percent ?? 0))),
            correctCount: tab === "PHONETICS"
              ? phoneticsSummary.correctCount
              : grammarSummary?.correctCount ?? attempt?.correctCount,
            totalCount: tab === "PHONETICS"
              ? phoneticsSummary.totalCount
              : grammarSummary?.totalCount ?? attempt?.totalCount,
            wrongAnswers: tab === "PHONETICS" ? phoneticsWrongAnswers : reviewableAttemptResults,
            translationSubmissionId: translationSubmission?.id ?? null,
            hskPracticeSubmissionId: hskPracticeSubmission?.id ?? null,
            pendingWorkbookAttemptId,
          };
          }),
        };
      });

      return {
        student: {
          ...enrollment.user,
          zaloUrl: enrollment.user.phone ? `https://zalo.me/${enrollment.user.phone.replace(/\D/g, "")}` : null,
        },
        lastActivityAt: latestActivityAt?.toISOString() ?? null,
        lessons: studentLessons,
        reviews: reviews.map((review) => {
          const key = `${enrollment.userId}:${review.id}`;
          const attempt = reviewProgressByKey.get(key);
          const attempts = reviewAttemptsByKey.get(key) ?? [];
          return {
            id: review.id,
            percentage: attempt?.status === "RETURNED" ? attempt.percentage : null,
            status: attempt?.status ?? null,
            hasAttempt: Boolean(attempt),
            attemptCount: attempts.length,
            lastAttemptAt: attempt?.completedAt.toISOString() ?? null,
          };
        }),
        mockExams: courseMockExams.map((mockExam, index) => {
          const attempts = mockExamAttempts.filter((attempt) => (
            attempt.userId === enrollment.userId && attempt.mockExamId === mockExam.id
          ));
          const latest = mockExamProgressByKey.get(`${enrollment.userId}:${mockExam.id}`);
          return {
            id: mockExam.id,
            label: `Thi thử ${index + 1}`,
            title: mockExam.title,
            questionCount: mockExam.sections.reduce((total, section) => total + section._count.questions, 0),
            attemptCount: attempts.length,
            attempts: attempts.map((attempt) => ({
              id: attempt.id,
              attemptNumber: attempt.attemptNumber,
              status: attempt.status,
              percentage: attempt.percentage,
              passed: attempt.passed,
              startedAt: attempt.startedAt.toISOString(),
              submittedAt: attempt.submittedAt?.toISOString() ?? null,
            })),
            latest: latest ? {
              id: latest.id,
              status: latest.status,
              percentage: latest.percentage,
              passed: latest.passed,
              attemptNumber: latest.attemptNumber,
              startedAt: latest.startedAt.toISOString(),
              submittedAt: latest.submittedAt?.toISOString() ?? null,
            } : null,
          };
        }),
        assessments: courseAssessments.map((assessment, index) => {
          const attempts = assessmentAttemptsByUserAssessment.get(`${enrollment.userId}:${assessment.id}`) ?? [];
          const latest = attempts[0];
          const pendingAttempt = attempts.find((attempt) => (
            attempt.status === "SUBMITTED" && attempt.pendingManualCount > 0
          ));
          return {
            id: assessment.id,
            label: `Đề kiểm tra ${index + 1}`,
            title: assessment.title,
            questionCount: assessment.sections.reduce((total, section) => total + section._count.questions, 0),
            attemptCount: attempts.length,
            latest: latest ? {
              id: latest.id,
              status: latest.status,
              pendingManualCount: latest.pendingManualCount,
              percentage: latest.percentage,
              passed: latest.passed,
              attemptNumber: latest.attemptNumber,
              totalPoints: latest.totalPoints,
              earnedPoints: latest.earnedPoints,
              startedAt: latest.startedAt.toISOString(),
              submittedAt: latest.submittedAt?.toISOString() ?? null,
            } : null,
            pendingAttemptId: pendingAttempt?.id ?? null,
            pendingAttemptNumber: pendingAttempt?.attemptNumber ?? null,
            targetAttemptId: pendingAttempt?.id ?? latest?.id ?? null,
          };
        }),
      };
    });

    const perStudent = new Map<string, Set<string>>();
    for (const row of progressRows) {
      const completed = row.tab === "VOCABULARY_TEST"
        ? row.attempts[0]?.passed === true
        : row.tab === "GRAMMAR"
          ? grammarProgressByUserLesson.get(`${row.userId}:${row.lessonId}`)?.completed === true
          : row.completed;
      if (!completed) continue;
      const current = perStudent.get(row.userId) ?? new Set<string>();
      current.add(`${row.lessonId}:${row.tab}`);
      perStudent.set(row.userId, current);
    }

    const totalTabs = lessonIds.length * LESSON_TAB_KEYS.length;
    const studentSummary = cls.enrollments.map((enrollment) => {
      const completedTabs = perStudent.get(enrollment.userId)?.size ?? 0;
      const completionPercent = totalTabs > 0 ? Math.round((completedTabs / totalTabs) * 100) : 0;
      return {
        student: enrollment.user,
        completedTabs,
        totalTabs,
        completionPercent,
      };
    });
    const completedTabsTotal = studentSummary.reduce((sum, item) => sum + item.completedTabs, 0);
    const overallPercent = studentSummary.length > 0 && totalTabs > 0
      ? Math.round((completedTabsTotal / (studentSummary.length * totalTabs)) * 100)
      : 0;
    const latestProgress = progressRows
      .filter((row) => row.lastAttemptAt || row.updatedAt)
      .sort((a, b) => (b.lastAttemptAt ?? b.updatedAt).getTime() - (a.lastAttemptAt ?? a.updatedAt).getTime())[0];
    const pendingAssessmentsById = new Map<string, {
      assessmentId: string;
      title: string;
      attempts: {
        attemptId: string;
        userId: string;
        studentName: string;
        attemptNumber: number;
        pendingManualCount: number;
        submittedAt: string | null;
      }[];
    }>();
    for (const attempt of assessmentAttempts) {
      if (attempt.status !== "SUBMITTED" || attempt.pendingManualCount < 1) continue;
      const assessment = courseAssessments.find((item) => item.id === attempt.assessmentId);
      const enrollment = enrollmentsByUserId.get(attempt.userId);
      if (!assessment || !enrollment) continue;
      const pendingAttempt = {
        attemptId: attempt.id,
        userId: attempt.userId,
        studentName: enrollment.user.name ?? enrollment.user.email,
        attemptNumber: attempt.attemptNumber,
        pendingManualCount: attempt.pendingManualCount,
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
      };
      const pending = pendingAssessmentsById.get(assessment.id);
      if (pending) {
        pending.attempts.push(pendingAttempt);
      } else {
        pendingAssessmentsById.set(assessment.id, {
          assessmentId: assessment.id,
          title: assessment.title,
          attempts: [pendingAttempt],
        });
      }
    }

    return {
      ...cls,
      lessons,
      courseItems: progressItems,
      suggestedLessonId: latestProgress?.lessonId ?? lessons[0]?.id ?? null,
      overallPercent,
      pendingGrammarAttempts,
      pendingWorkbookAttempts: workbookPendingAttempts.flatMap((attempt) => {
        const details = isRecord(attempt.details) ? attempt.details : {};
        const enrollment = enrollmentsByUserId.get(attempt.userId);
        const lesson = lessonsById.get(attempt.lessonId);
        if (!enrollment || !lesson) return [];
        return [{
          id: attempt.id,
          lessonId: attempt.lessonId,
          userId: attempt.userId,
          studentName: enrollment.user.name ?? enrollment.user.email,
          lessonTitle: lesson.title,
          blockTitle: typeof details.blockTitle === "string" ? details.blockTitle : "Sách bài tập",
          completedAt: attempt.completedAt.toISOString(),
        }];
      }),
      pendingTranslationSubmissions: submissionsWithAcceptedAnswers.filter((submission) =>
        submission.source === "TRANSLATION"
        && submission.status === "SUBMITTED"
        && submission.lesson.courseId === cls.courseId
        && cls.enrollments.some((enrollment) => enrollment.userId === submission.student.id)
      ),
      pendingHskPracticeSubmissions: hskPracticeSubmissions.filter((submission) =>
        submission.status === "SUBMITTED"
        && submission.lesson.courseId === cls.courseId
        && cls.enrollments.some((enrollment) => enrollment.userId === submission.student.id)
      ),
      pendingAssessmentAttempts: [...pendingAssessmentsById.values()].map((assessment) => ({
        ...assessment,
        count: assessment.attempts.length,
      })),
      studentSummary,
      activityData,
    };
  }));
  const pendingReviewAttempts = assignedCourseIds.length > 0 && assignedStudentIds.length > 0
    ? await prisma.courseReviewAttempt.findMany({
        where: {
          status: { in: ["SUBMITTED", "GRADED"] },
          userId: { in: assignedStudentIds },
          reviewSet: { courseId: { in: assignedCourseIds } },
        },
        orderBy: { completedAt: "asc" },
        select: {
          id: true,
          status: true,
          completedAt: true,
          answers: true,
          grades: true,
          reviewSet: {
            select: {
              id: true,
              title: true,
              courseId: true,
              questions: {
                orderBy: [{ order: "asc" }, { id: "asc" }],
                select: { id: true, prompt: true, answer: true, acceptedAnswers: true },
              },
            },
          },
          user: { select: { id: true, name: true, email: true } },
        },
      })
    : [];
  const pendingReviews = pendingReviewAttempts.flatMap((attempt) => {
    const assignedClass = myClasses.find((cls) =>
      cls.courseId === attempt.reviewSet.courseId
      && cls.enrollments.some((enrollment) => enrollment.userId === attempt.user.id)
    );
    return assignedClass
      ? [{
          id: attempt.id,
          status: attempt.status,
          completedAt: attempt.completedAt.toISOString(),
          classId: assignedClass.id,
          className: assignedClass.name,
          courseId: attempt.reviewSet.courseId,
          reviewSetId: attempt.reviewSet.id,
          reviewSetTitle: attempt.reviewSet.title,
          studentName: attempt.user.name ?? attempt.user.email,
          questions: attempt.reviewSet.questions.map((question) => {
            const submittedAnswers = isRecord(attempt.answers) ? attempt.answers : {};
            const submittedAnswer = submittedAnswers[question.id];
            const answer = typeof submittedAnswer === "string" ? submittedAnswer : "";
            const savedGrade = Array.isArray(attempt.grades)
              ? attempt.grades.find((grade) => isRecord(grade) && grade.questionId === question.id)
              : null;
            return {
              id: question.id,
              prompt: question.prompt,
              answer,
              correctAnswer: question.answer,
              suggestedCorrect: isReviewAnswerCorrect(answer, [question.answer, ...question.acceptedAnswers]),
              correct: isRecord(savedGrade) && typeof savedGrade.correct === "boolean" ? savedGrade.correct : null,
              feedback: isRecord(savedGrade) && typeof savedGrade.feedback === "string" ? savedGrade.feedback : "",
            };
          }),
        }]
      : [];
  });
  const requestedGrammarAttempt = initialGradeAttemptId
    ? await prisma.lessonTabAttempt.findFirst({
        where: {
          id: initialGradeAttemptId,
          userId: { in: assignedStudentIds },
          tab: "GRAMMAR",
          mode: "FILL",
          lesson: { courseId: { in: assignedCourseIds } },
        },
        select: {
          id: true,
          userId: true,
          lessonId: true,
          completedAt: true,
          details: true,
          lesson: { select: { courseId: true, title: true } },
          user: { select: { name: true, email: true } },
        },
      })
    : null;
  const requestedGrammarDetails = isRecord(requestedGrammarAttempt?.details)
    ? requestedGrammarAttempt.details
    : {};
  const requestedGrammarClass = requestedGrammarAttempt
    ? myClasses.find((cls) =>
        cls.courseId === requestedGrammarAttempt.lesson.courseId
        && cls.enrollments.some((enrollment) => enrollment.userId === requestedGrammarAttempt.userId)
      )
    : null;
  const initialGrammarAttempt = requestedGrammarAttempt
    && requestedGrammarClass
    && requestedGrammarDetails.questionType === "FILL"
    && (
      requestedGrammarDetails.reviewPending === true
      || isRecord(requestedGrammarDetails.teacherGrading)
    )
    ? {
        classId: requestedGrammarClass.id,
        courseId: requestedGrammarAttempt.lesson.courseId,
        attempt: {
          id: requestedGrammarAttempt.id,
          lessonId: requestedGrammarAttempt.lessonId,
          userId: requestedGrammarAttempt.userId,
          studentName: requestedGrammarAttempt.user.name ?? requestedGrammarAttempt.user.email,
          lessonTitle: requestedGrammarAttempt.lesson.title,
          sectionTitle: typeof requestedGrammarDetails.sectionTitle === "string"
            ? requestedGrammarDetails.sectionTitle
            : "Dịch câu",
          completedAt: requestedGrammarAttempt.completedAt.toISOString(),
        },
      }
    : null;

  return {
    user,
    myCourses,
    myClasses,
    classSummaries,
    classLeaderboards,
    pendingReviews,
    totalLessons,
    totalStudents,
    initialGradeAttemptId,
    initialGrammarAttempt,
    initialWorkbookAttemptId,
    initialWorkbookTargetUrl,
    initialTranslationSubmissionId,
    initialTranslationSubmission: initialSubmissionWithAcceptedAnswers,
    translationSubmissions: submissionsWithAcceptedAnswers,
  };
}

export async function action({ request }: ActionFunctionArgs) {
  const user = await requireRole(request, ["teacher"]);
  const form = await request.formData();
  if (String(form.get("intent")) !== "grade-translation") {
    return { error: "Thao tác không hợp lệ." };
  }

  const submissionId = String(form.get("submissionId") ?? "");
  const teacherComment = String(form.get("teacherComment") ?? "").trim();
  if (!submissionId) return { error: "Thiếu bài nộp luyện dịch." };

  let questionGrades: unknown;
  try {
    questionGrades = JSON.parse(String(form.get("questionGrades") ?? ""));
  } catch {
    return { error: "Không đọc được kết quả chấm từng câu. Vui lòng kiểm tra và thử lại." };
  }
  if (!Array.isArray(questionGrades)) return { error: "Thiếu kết quả chấm từng câu." };

  const submission = await prisma.translationSubmission.findUnique({
    where: { id: submissionId },
    include: { lesson: { select: { id: true, title: true, courseId: true } } },
  });
  if (!submission) return { error: "Không tìm thấy bài nộp." };

  const assignedClass = await prisma.class.findFirst({
    where: {
      teacherId: user.id,
      completedAt: null,
      courseId: submission.lesson.courseId,
      enrollments: { some: { userId: submission.studentId } },
    },
    select: { id: true, enrollments: { select: { userId: true } } },
  });
  if (!assignedClass) return { error: "Bạn không có quyền chấm bài này." };
  const maxScore = submission.maxScore > 0 ? submission.maxScore : 10;

  if (!Array.isArray(submission.answers) || submission.answers.length === 0) {
    return { error: "Bài nộp không có câu trả lời để chấm." };
  }
  const answerRecords = submission.answers.map((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    return item as Record<string, unknown>;
  });
  if (answerRecords.some((record) => record === null)) {
    return { error: "Dữ liệu câu trả lời không hợp lệ. Không thể lưu điểm." };
  }

  const gradeByQuestionId = new Map<string, boolean>();
  for (const grade of questionGrades) {
    if (typeof grade !== "object" || grade === null || Array.isArray(grade)) {
      return { error: "Kết quả chấm câu không hợp lệ." };
    }
    const record = grade as Record<string, unknown>;
    if (typeof record.questionId !== "string" || typeof record.correct !== "boolean") {
      return { error: "Hãy chọn Đúng hoặc Sai cho từng câu." };
    }
    gradeByQuestionId.set(record.questionId, record.correct);
  }

  const validAnswerRecords = answerRecords as Record<string, unknown>[];
  const questionIds = validAnswerRecords.map((record) => String(record.questionId ?? ""));
  const questionIdSet = new Set(questionIds);
  if (
    questionIds.some((questionId) => !questionId || !gradeByQuestionId.has(questionId))
    || gradeByQuestionId.size !== questionIds.length
    || questionIdSet.size !== questionIds.length
    || Array.from(gradeByQuestionId.keys()).some((questionId) => !questionIdSet.has(questionId))
  ) {
    return { error: "Hãy chọn Đúng hoặc Sai cho từng câu." };
  }

  const correctCount = validAnswerRecords.reduce(
    (count, record) => count + (gradeByQuestionId.get(String(record.questionId)) ? 1 : 0),
    0,
  );
  const score = Math.round((correctCount / validAnswerRecords.length) * maxScore * 10) / 10;
  const gradedAnswers = validAnswerRecords.map((record) => {
    const questionId = String(record.questionId);
    return {
      questionId,
      prompt: typeof record.prompt === "string" ? record.prompt : "",
      sampleAnswer: typeof record.sampleAnswer === "string" ? record.sampleAnswer : "",
      maxScore: typeof record.maxScore === "number" ? record.maxScore : 10,
      answer: typeof record.answer === "string" ? record.answer : "",
      teacherComment: String(form.get(`translation-comment-${questionId}`) ?? "").trim(),
      teacherCorrect: gradeByQuestionId.get(questionId) === true,
      source: submission.source,
      ...(typeof record.sectionIndex === "number" ? { sectionIndex: record.sectionIndex } : {}),
      ...(typeof record.sectionTitle === "string" ? { sectionTitle: record.sectionTitle } : {}),
      acceptedAnswers: Array.isArray(record.acceptedAnswers)
        ? record.acceptedAnswers.filter((answer): answer is string => typeof answer === "string")
        : [],
    };
  });

  await prisma.translationSubmission.update({
    where: { id: submissionId },
    data: {
      score,
      maxScore,
      teacherComment,
      answers: gradedAnswers,
      teacherId: user.id,
      status: "GRADED",
      gradedAt: new Date(),
    },
  });
  if (submission.source === "TRANSLATION") {
    const translationAttempt = await prisma.lessonTabAttempt.findFirst({
      where: { userId: submission.studentId, lessonId: submission.lessonId, tab: "TRANSLATION" },
      orderBy: { completedAt: "desc" },
      select: { id: true },
    });
    if (translationAttempt) {
      await prisma.lessonTabAttempt.update({
        where: { id: translationAttempt.id },
        data: {
          score,
          passed: score >= maxScore * 0.5,
          completedAt: new Date(),
          details: { submissionId, status: "GRADED", score, totalQuestions: Array.isArray(submission.answers) ? submission.answers.length : 0 },
        },
      });
    }
  }
  const isHskPracticeSubmission = submission.source === "HSK_PRACTICE";
  const notificationData = {
    actorId: user.id,
    title: isHskPracticeSubmission ? "Giáo viên đã chấm bài luyện tập HSK" : "Giáo viên đã trả bài luyện dịch",
    message: `Bài “${submission.lesson.title}” đã được chấm: ${score}/${maxScore}.${teacherComment ? ` Nhận xét: ${teacherComment}` : ""}`,
    targetUrl: `/student/courses/${submission.lesson.courseId}/lessons/${submission.lesson.id}?tab=${isHskPracticeSubmission ? "HSK_PRACTICE" : "TRANSLATION"}`,
    readAt: null,
  };
  const existingNotification = await prisma.userNotification.updateMany({
    where: {
      recipientId: submission.studentId,
      kind: isHskPracticeSubmission ? "HSK_PRACTICE_GRADED" : "TRANSLATION_GRADED",
      entityId: submissionId,
    },
    data: notificationData,
  });
  if (existingNotification.count === 0) {
    await prisma.userNotification.create({
      data: {
        ...notificationData,
        recipientId: submission.studentId,
        kind: isHskPracticeSubmission ? "HSK_PRACTICE_GRADED" : "TRANSLATION_GRADED",
        entityId: submissionId,
      },
    });
  }
  const nextSubmission = await prisma.translationSubmission.findFirst({
    where: {
      id: { not: submissionId },
      status: "SUBMITTED",
      lesson: { courseId: submission.lesson.courseId },
      studentId: { in: assignedClass.enrollments.map((enrollment) => enrollment.userId) },
    },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  return { success: true as const, submissionId, nextSubmissionId: nextSubmission?.id ?? null };
}

function activityTone(status: string, isPastLesson: boolean) {
  if (status === "completed") return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300";
  if (status === "waiting") return "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300";
  if (status === "partial") return "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300";
  if (status === "unavailable") return "bg-muted/40 text-muted-foreground";
  if (isPastLesson) return "border border-dashed border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300";
  return "bg-muted text-muted-foreground";
}

function getDisplayedActivityPercent(result: DashboardLessonActivity | undefined, activityTab: string) {
  if (result?.status === "completed") return result.score;
  if (result?.status !== "partial") return null;
  return activityTab === "PHONETICS" || activityTab === "VOCABULARY_TEST"
    ? result.score
    : result.percent;
}

function getActivityProgressStatus(result: DashboardLessonActivity | undefined, activityTab: string) {
  const displayedPercent = getDisplayedActivityPercent(result, activityTab);
  return displayedPercent == null
    ? result?.status
    : displayedPercent >= 80 ? "completed" : "partial";
}

function getActivityStatusColor(status: string | undefined, isPastLesson: boolean): ProgressStatusColor | null {
  if (status === "completed") return "green";
  if (status === "partial") return "yellow";
  if (isPastLesson && status === "missing") return "red";
  return null;
}

function lessonProgressTone(percent: number) {
  if (percent === 0) return "bg-muted text-muted-foreground";
  if (!isLessonProgressGreen(percent)) return "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300";
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300";
}

function formatLeaderboardStudyTime(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (hours > 0) parts.push(`${hours} giờ`);
  if (minutes > 0) parts.push(`${minutes} phút`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds} giây`);
  return parts.join(" ");
}

export default function TeacherIndex() {
  const { user, myCourses, myClasses, classSummaries, classLeaderboards, pendingReviews, totalLessons, totalStudents, initialGradeAttemptId, initialGrammarAttempt, initialWorkbookAttemptId, initialWorkbookTargetUrl, initialTranslationSubmissionId, initialTranslationSubmission, translationSubmissions } = useLoaderData<typeof loader>();
  const location = useLocation();
  const isProgressRoute = location.pathname === "/teacher/progress";
  const navigate = useNavigate();
  const gradingFetcher = useFetcher<GrammarAttemptData & { success?: boolean }>();
  const reviewProgressFetcher = useFetcher<typeof courseItemProgressLoader>();
  const reviewGradingFetcher = useFetcher<typeof courseItemProgressAction>();
  const mockExamAttemptFetcher = useFetcher<typeof mockExamAttemptLoader>();
  const assessmentGradingFetcher = useFetcher<typeof courseItemProgressLoader>();
  const assessmentGradeSubmitFetcher = useFetcher<typeof courseItemProgressAction>();
  const gradeSubmitFetcher = useFetcher<{ success?: boolean; attemptId?: string; error?: string }>();
  const workbookGradingFetcher = useFetcher<WorkbookGradingData>();
  const workbookGradeSubmitFetcher = useFetcher<{ success?: boolean; attemptId?: string; error?: string }>();
  const TranslationGradeFetcher = useFetcher<{
    success?: boolean;
    error?: string;
    submissionId?: string;
    nextSubmissionId?: string | null;
  }>();
  const revalidator = useRevalidator();
  const requestedClassId = new URLSearchParams(location.search).get("classId");
  const initialSelectedClassId = classSummaries.find((cls) => cls.id === requestedClassId)?.id
    ?? classSummaries[0]?.id
    ?? "";
  const [selectedClassId, setSelectedClassId] = useState(initialSelectedClassId);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [isReminderDetailsOpen, setIsReminderDetailsOpen] = useState(false);
  const [reminderLessonFilter, setReminderLessonFilter] = useState("all");
  const [reminderSearch, setReminderSearch] = useState("");
  const [expandedReminderStudentIds, setExpandedReminderStudentIds] = useState<Set<string>>(() => new Set());
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const [selectedMockExamId, setSelectedMockExamId] = useState<string | null>(null);
  const [progressView, setProgressView] = useState<"overview" | "lesson">("overview");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedActivityReview, setSelectedActivityReview] = useState<ActivityReviewDialogState | null>(null);
  const [selectedReviewProgress, setSelectedReviewProgress] = useState<ReviewProgressDialogState | null>(null);
  const [selectedMockExamProgress, setSelectedMockExamProgress] = useState<MockExamProgressDialogState | null>(null);
  const [selectedLessonReview, setSelectedLessonReview] = useState<LessonReviewDialogState | null>(null);
  const [selectedLessonScriptId, setSelectedLessonScriptId] = useState<string | null>(null);
  const [pendingGrammarClassId, setPendingGrammarClassId] = useState<string | null>(null);
  const [pendingReviewClassId, setPendingReviewClassId] = useState<string | null>(null);
  const [pendingAssessmentDialog, setPendingAssessmentDialog] = useState<{ classId: string; assessmentId: string } | null>(null);
  const [assessmentGradingAttempt, setAssessmentGradingAttempt] = useState<AssessmentGradingDialogState | null>(null);
  const [assessmentGradeSubmissionAttemptId, setAssessmentGradeSubmissionAttemptId] = useState<string | null>(null);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [selectedLeaderboardClassId, setSelectedLeaderboardClassId] = useState<string | null>(null);
  const [unsavedReviewCloseTarget, setUnsavedReviewCloseTarget] = useState<"queue" | "progress" | null>(null);
  const [dirtyReviewAttemptIds, setDirtyReviewAttemptIds] = useState<Set<string>>(() => new Set());
  const [reviewGradeOverrides, setReviewGradeOverrides] = useState<Record<string, boolean>>({});
  const [pendingGradingTab, setPendingGradingTab] = useState<"grammar" | "translation" | "hskPractice" | "workbook">("grammar");
  const [gradingAttemptId, setGradingAttemptId] = useState<string | null>(null);
  const [workbookGradingAttemptId, setWorkbookGradingAttemptId] = useState<string | null>(null);
  const [selectedTranslationSubmissionId, setSelectedTranslationSubmissionId] = useState<string | null>(initialTranslationSubmission?.id ?? null);
  const [translationQuestionGrades, setTranslationQuestionGrades] = useState<Record<string, boolean | null>>({});
  const [translationQuestionFilter, setTranslationQuestionFilter] = useState<"all" | "correct" | "incorrect" | "ungraded">("all");
  const [grammarQuestionFilter, setGrammarQuestionFilter] = useState<"all" | "correct" | "incorrect">("all");
  const [progressStatusFilter, setProgressStatusFilter] = useState<ProgressStatusFilter>("all");
  const translationGradingContentRef = useRef<HTMLDivElement>(null);
  const leaderboardDialogRef = useRef<HTMLElement>(null);
  const leaderboardCloseButtonRef = useRef<HTMLButtonElement>(null);
  const [gradingQueue, setGradingQueue] = useState<{ courseId: string; attempt: PendingGrammarAttempt }[]>([]);
  const [gradingQueueIndex, setGradingQueueIndex] = useState<number | null>(null);
  const [gradingComplete, setGradingComplete] = useState(false);
  const [grades, setGrades] = useState<TeacherGrammarGrade[]>([]);
  const [expandedGrammarFeedbackIds, setExpandedGrammarFeedbackIds] = useState<Set<string>>(() => new Set());
  const [initializedGradeAttemptId, setInitializedGradeAttemptId] = useState<string | null>(null);
  const handledGradeAttemptId = useRef<string | null>(null);
  const handledReviewGradingAttemptId = useRef<string | null>(null);
  const handledAssessmentGradeAttemptId = useRef<string | null>(null);
  const handledInitialGradeNavigationKey = useRef<string | null>(null);
  const handledInitialWorkbookAttemptId = useRef<string | null>(null);
  const handledWorkbookGradeAttemptId = useRef<string | null>(null);
  const handledInitialTranslationNavigationKey = useRef<string | null>(null);
  const handledTranslationGradeSubmissionId = useRef<string | null>(null);
  const selectedClass = classSummaries.find((cls) => cls.id === selectedClassId) ?? classSummaries[0];
  const pendingGrammarClass = classSummaries.find((cls) => cls.id === pendingGrammarClassId);
  const pendingReviewClass = myClasses.find((cls) => cls.id === pendingReviewClassId);
  const pendingAssessmentDialogClass = classSummaries.find((cls) => cls.id === pendingAssessmentDialog?.classId);
  const pendingAssessmentDialogItem = pendingAssessmentDialogClass?.pendingAssessmentAttempts.find(
    (assessment) => assessment.assessmentId === pendingAssessmentDialog?.assessmentId,
  );
  const assessmentGradingData = assessmentGradingFetcher.data?.item.type === "assessments"
    ? assessmentGradingFetcher.data
    : null;
  const assessmentGradingStudent = assessmentGradingData?.students.find(
    (student) => "assessmentAttempts" in student && student.id === assessmentGradingAttempt?.studentId,
  );
  const assessmentGradingAttemptData = assessmentGradingStudent && "assessmentAttempts" in assessmentGradingStudent
    ? assessmentGradingStudent.assessmentAttempts.find(
        (attempt) => attempt.id === assessmentGradingAttempt?.attemptId,
      )
    : undefined;
  const pendingClassReviews = pendingReviews.filter((attempt) => attempt.classId === pendingReviewClassId);
  const selectedLeaderboard = classLeaderboards.find((item) => item.id === selectedLeaderboardClassId)
    ?? classLeaderboards[0];
  const closePendingReviewModalAndDiscard = () => {
    setUnsavedReviewCloseTarget(null);
    setPendingReviewClassId(null);
    const attemptPrefixes = pendingClassReviews.map((attempt) => `${attempt.id}:`);
    setReviewGradeOverrides((current) => Object.fromEntries(
      Object.entries(current).filter(([key]) => !attemptPrefixes.some((prefix) => key.startsWith(prefix))),
    ));
    setDirtyReviewAttemptIds((current) => {
      const next = new Set(current);
      for (const attempt of pendingClassReviews) next.delete(attempt.id);
      return next;
    });
  };
  const closePendingReviewModal = () => {
    const hasUnsavedChanges = pendingClassReviews.some((attempt) => dirtyReviewAttemptIds.has(attempt.id));
    if (hasUnsavedChanges) {
      setUnsavedReviewCloseTarget("queue");
      return false;
    }
    closePendingReviewModalAndDiscard();
    return true;
  };
  const markReviewAttemptDirty = (attemptId: string) => {
    setDirtyReviewAttemptIds((current) => new Set(current).add(attemptId));
  };
  useEffect(() => {
    const result = reviewGradingFetcher.data;
    if (
      reviewGradingFetcher.state !== "idle"
      || !result?.success
      || !("attemptId" in result)
      || !result.attemptId
      || handledReviewGradingAttemptId.current === result.attemptId
    ) return;
    const attemptId = result.attemptId;
    handledReviewGradingAttemptId.current = attemptId;
    setReviewGradeOverrides((current) => Object.fromEntries(
      Object.entries(current).filter(([key]) => !key.startsWith(`${attemptId}:`)),
    ));
    setDirtyReviewAttemptIds((current) => {
      if (!current.has(attemptId)) return current;
      const next = new Set(current);
      next.delete(attemptId);
      return next;
    });
    revalidator.revalidate();
  }, [reviewGradingFetcher.data, reviewGradingFetcher.state, revalidator]);
  const pendingGradingTabs = pendingGrammarClass
    ? [
        { id: "grammar" as const, label: "Ngữ pháp", count: pendingGrammarClass.pendingGrammarAttempts.length },
        { id: "translation" as const, label: "Luyện dịch", count: pendingGrammarClass.pendingTranslationSubmissions.length },
        { id: "hskPractice" as const, label: "Luyện tập HSK", count: pendingGrammarClass.pendingHskPracticeSubmissions.length },
        { id: "workbook" as const, label: "Sách bài tập", count: pendingGrammarClass.pendingWorkbookAttempts.length },
      ].filter((tab) => tab.count > 0)
    : [];
  const activePendingGradingTab = pendingGradingTabs.some((tab) => tab.id === pendingGradingTab)
    ? pendingGradingTab
    : pendingGradingTabs[0]?.id ?? "grammar";
  const openReviewProgress = (
    review: { id: string; title: string },
    student: { id: string; name: string | null; email: string },
  ) => {
    if (!selectedClass) return;
    setSelectedReviewProgress({
      classId: selectedClass.id,
      reviewId: review.id,
      reviewTitle: review.title,
      studentId: student.id,
      studentName: student.name ?? student.email,
    });
    reviewProgressFetcher.load(
      `/teacher/courses/${selectedClass.courseId}/progress/reviews/${review.id}?classId=${encodeURIComponent(selectedClass.id)}`,
    );
  };
  const openMockExamProgress = (
    mockExam: DashboardMockExamItem,
    student: { id: string; name: string | null; email: string },
  ) => {
    if (!selectedClass) return;
    const exam = selectedClass.activityData
      .find((entry) => entry.student.id === student.id)
      ?.mockExams.find((entry) => entry.id === mockExam.id);
    const latestAttempt = exam?.attempts[0];
    if (!latestAttempt) return;
    setSelectedMockExamProgress({
      classId: selectedClass.id,
      mockExamId: mockExam.id,
      mockExamTitle: mockExam.title,
      studentId: student.id,
      studentName: student.name ?? student.email,
      attemptId: latestAttempt.id,
    });
    mockExamAttemptFetcher.load(
      `/teacher/courses/${selectedClass.courseId}/progress/mock-exams/${mockExam.id}/students/${student.id}/attempts/${latestAttempt.id}`,
    );
  };
  const openMockExamAttempt = (attemptId: string) => {
    if (!selectedMockExamProgress || !selectedClass) return;
    setSelectedMockExamProgress({ ...selectedMockExamProgress, attemptId });
    mockExamAttemptFetcher.load(
      `/teacher/courses/${selectedClass.courseId}/progress/mock-exams/${selectedMockExamProgress.mockExamId}/students/${selectedMockExamProgress.studentId}/attempts/${attemptId}`,
    );
  };
  const selectedLesson = selectedClass?.lessons.find((lesson) => lesson.id === selectedLessonId)
    ?? selectedClass?.lessons.find((lesson) => lesson.id === selectedClass.suggestedLessonId)
    ?? selectedClass?.lessons[0];
  const selectedReviewItem = selectedClass?.courseItems.find(
    (item): item is DashboardReviewItem => item.kind === "review" && item.id === selectedReviewId,
  );
  const selectedMockExamItem = selectedClass?.courseItems.find(
    (item): item is DashboardMockExamItem => item.kind === "mockExam" && item.id === selectedMockExamId,
  );
  const sortedActivityData = selectedClass
    ? selectedClass.activityData
        .map((student) => {
          const lessons = progressView === "lesson"
            ? student.lessons.filter((lesson) => lesson.id === selectedLesson?.id)
            : student.lessons;
          const completedCount = lessons.reduce(
            (sum, lesson) => sum + getLessonProgress(lesson.activities).completed,
            0,
          ) + (progressView === "overview"
            ? student.reviews.filter((review) => review.hasAttempt).length
              + student.mockExams.filter((exam) => exam.latest?.status === "SUBMITTED").length
            : 0);
          return { student, completedCount };
        })
        .sort((a, b) => (
          b.completedCount - a.completedCount
          || (a.student.student.name ?? a.student.student.email)
            .localeCompare(b.student.student.name ?? b.student.student.email, "vi")
        ))
        .map(({ student }) => student)
    : [];
  const selectedLessonActivities = selectedLesson
    ? DASHBOARD_ACTIVITIES.filter(({ tab }) =>
        STUDENT_ALWAYS_VISIBLE_ACTIVITIES.includes(tab) || selectedLesson.availableActivities[tab]
      )
    : [];
  const suggestedLessonOrder = selectedClass?.lessons.find((lesson) => lesson.id === selectedClass.suggestedLessonId)?.order ?? 0;
  const isSelectedLessonPast = Boolean(selectedLesson && selectedLesson.order < suggestedLessonOrder);
  const lessonActivityStatusByStudent = sortedActivityData.map((student) => {
    const lesson = student.lessons.find((item) => item.id === selectedLesson?.id);
    const colors = new Set<ProgressStatusColor>();
    for (const activity of selectedLessonActivities) {
      const result = lesson?.activities.find((item) => item.tab === activity.tab);
      const color = getActivityStatusColor(getActivityProgressStatus(result, activity.tab), isSelectedLessonPast);
      if (color) colors.add(color);
    }
    return { student, colors };
  });
  const progressStatusFilterCounts = {
    all: lessonActivityStatusByStudent.length,
    green: lessonActivityStatusByStudent.filter(({ colors }) => colors.has("green")).length,
    yellow: lessonActivityStatusByStudent.filter(({ colors }) => colors.has("yellow")).length,
    red: lessonActivityStatusByStudent.filter(({ colors }) => colors.has("red")).length,
  };
  const visibleLessonActivityData = progressStatusFilter === "all"
    ? lessonActivityStatusByStudent
    : lessonActivityStatusByStudent.filter(({ colors }) => colors.has(progressStatusFilter));
  const selectedStudent = selectedClass?.activityData.find((item) => item.student.id === selectedStudentId);
  const reviewProgressData = reviewProgressFetcher.data;
  const selectedReviewProgressData = selectedReviewProgress
    && reviewProgressData?.item.type === "reviews"
    && reviewProgressData.item.id === selectedReviewProgress.reviewId
    && reviewProgressData.selectedClass?.id === selectedReviewProgress.classId
    ? reviewProgressData
    : null;
  const selectedReviewProgressStudent = selectedReviewProgressData?.students.find(
    (student) => student.id === selectedReviewProgress?.studentId,
  );
  const selectedReviewAttempts = selectedReviewProgressStudent && "reviewAttempts" in selectedReviewProgressStudent
    ? selectedReviewProgressStudent.reviewAttempts
    : null;
  const closeReviewProgressAndDiscard = () => {
    setUnsavedReviewCloseTarget(null);
    setSelectedReviewProgress(null);
    const attemptPrefixes = (selectedReviewAttempts ?? []).map((attempt) => `${attempt.id}:`);
    setReviewGradeOverrides((current) => Object.fromEntries(
      Object.entries(current).filter(([key]) => !attemptPrefixes.some((prefix) => key.startsWith(prefix))),
    ));
    setDirtyReviewAttemptIds((current) => {
      const next = new Set(current);
      for (const attempt of selectedReviewAttempts ?? []) next.delete(attempt.id);
      return next;
    });
  };
  const closeReviewProgress = () => {
    const hasUnsavedChanges = selectedReviewAttempts?.some(
      (attempt) => attempt.status !== "RETURNED" && dirtyReviewAttemptIds.has(attempt.id),
    );
    if (hasUnsavedChanges) {
      setUnsavedReviewCloseTarget("progress");
      return false;
    }
    setSelectedReviewProgress(null);
    return true;
  };
  const discardUnsavedReviewChanges = () => {
    if (unsavedReviewCloseTarget === "progress") {
      closeReviewProgressAndDiscard();
    } else {
      closePendingReviewModalAndDiscard();
    }
  };
  const selectedMockExamStudent = selectedMockExamProgress
    ? selectedClass?.activityData.find((entry) => entry.student.id === selectedMockExamProgress.studentId)
    : null;
  const selectedMockExam = selectedMockExamStudent?.mockExams.find(
    (exam) => exam.id === selectedMockExamProgress?.mockExamId,
  );
  const selectedMockExamAttempts = selectedMockExam?.attempts ?? [];
  const selectedMockExamAttemptData = mockExamAttemptFetcher.data
    && mockExamAttemptFetcher.data.mockExam.id === selectedMockExamProgress?.mockExamId
    && mockExamAttemptFetcher.data.student.id === selectedMockExamProgress?.studentId
    && mockExamAttemptFetcher.data.attempt.id === selectedMockExamProgress?.attemptId
    ? mockExamAttemptFetcher.data
    : null;
  const selectedTranslationSubmission = selectedTranslationSubmissionId
    ? translationSubmissions.find((item) => item.id === selectedTranslationSubmissionId)
      ?? (initialTranslationSubmission?.id === selectedTranslationSubmissionId ? initialTranslationSubmission : null)
    : null;
  const selectedTranslationClass = selectedTranslationSubmission
    ? classSummaries.find((cls) =>
        cls.courseId === selectedTranslationSubmission.lesson.courseId
        && cls.enrollments.some((enrollment) => enrollment.userId === selectedTranslationSubmission.student.id)
      )
    : null;
  const selectedTranslationLessonOrder = selectedTranslationClass?.lessons.find(
    (lesson) => lesson.id === selectedTranslationSubmission?.lesson.id,
  )?.displayOrder;
  const selectedTranslationAnswers = Array.isArray(selectedTranslationSubmission?.answers)
    ? selectedTranslationSubmission.answers as Array<{
        questionId?: string;
        prompt?: string;
        sampleAnswer?: string;
        acceptedAnswers?: string[];
        maxScore?: number;
        answer?: string;
        teacherComment?: string;
        teacherCorrect?: boolean;
      }>
    : [];
  const translationQuestionFilterCounts = {
    all: selectedTranslationAnswers.length,
    correct: selectedTranslationAnswers.filter((item) =>
      typeof item.questionId === "string" && translationQuestionGrades[item.questionId] === true
    ).length,
    incorrect: selectedTranslationAnswers.filter((item) =>
      typeof item.questionId === "string" && translationQuestionGrades[item.questionId] === false
    ).length,
    ungraded: selectedTranslationAnswers.filter((item) =>
      typeof item.questionId !== "string" || typeof translationQuestionGrades[item.questionId] !== "boolean"
    ).length,
  };
  const translationQuestionFilterOptions = [
    { value: "all", label: "Tất cả" },
    { value: "correct", label: "Đúng" },
    { value: "incorrect", label: "Sai" },
    { value: "ungraded", label: "Chưa chấm" },
  ] as const;
  const visibleTranslationQuestionCount = translationQuestionFilterCounts[translationQuestionFilter];
  const nextTranslationSubmission = selectedTranslationClass?.pendingTranslationSubmissions.find(
    (submission) => submission.id !== selectedTranslationSubmissionId,
  ) ?? selectedTranslationClass?.pendingHskPracticeSubmissions.find(
    (submission) => submission.id !== selectedTranslationSubmissionId,
  ) ?? null;
  const selectedIsHskPracticeSubmission = selectedTranslationSubmission?.source === "HSK_PRACTICE";
  const translationQuestionsFullyGraded = selectedTranslationAnswers.length > 0
    && selectedTranslationAnswers.every((item) =>
      typeof item.questionId === "string"
      && typeof translationQuestionGrades[item.questionId] === "boolean"
    );
  const gradedTranslationQuestionCount = selectedTranslationAnswers.filter((item) =>
    typeof item.questionId === "string"
    && typeof translationQuestionGrades[item.questionId] === "boolean"
  ).length;
  const correctTranslationQuestionCount = selectedTranslationAnswers.filter((item) =>
    typeof item.questionId === "string" && translationQuestionGrades[item.questionId] === true
  ).length;
  const expectedTranslationPercentage = selectedTranslationAnswers.length > 0
    ? Math.round((correctTranslationQuestionCount / selectedTranslationAnswers.length) * 100)
    : null;
  useEffect(() => {
    setTranslationQuestionFilter("all");
  }, [selectedTranslationSubmissionId]);
  useEffect(() => {
    if (!selectedTranslationSubmissionId || !selectedTranslationSubmission) {
      setTranslationQuestionGrades({});
      return;
    }
    setTranslationQuestionGrades(Object.fromEntries(
      selectedTranslationAnswers.flatMap((item) =>
        typeof item.questionId !== "string"
          ? []
          : [[
              item.questionId,
              typeof item.teacherCorrect === "boolean"
                ? item.teacherCorrect
                : selectedTranslationSubmission.source === "HSK_PRACTICE"
                  ? null
                  : suggestTranslationAnswerCorrect(
                    typeof item.answer === "string" ? item.answer : "",
                    typeof item.sampleAnswer === "string" ? item.sampleAnswer : "",
                    item.acceptedAnswers ?? [],
                  ),
            ]],
      ),
    ));
  }, [selectedTranslationSubmissionId, selectedTranslationSubmission?.answers]);
  useEffect(() => {
    setProgressStatusFilter("all");
  }, [selectedClassId, selectedLessonId]);
  useEffect(() => {
    if (!isLeaderboardOpen) return;

    const dialog = leaderboardDialogRef.current;
    if (!dialog) return;

    const previouslyFocusedElement = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    leaderboardCloseButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsLeaderboardOpen(false);
        return;
      }

      if (event.key !== "Tab") return;
      const focusableElements = dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );
      if (focusableElements.length === 0) return;
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    dialog.addEventListener("keydown", handleKeyDown);
    return () => {
      dialog.removeEventListener("keydown", handleKeyDown);
      previouslyFocusedElement?.focus();
    };
  }, [isLeaderboardOpen]);
  useEffect(() => {
    if (selectedTranslationSubmissionId) {
      translationGradingContentRef.current?.scrollTo({ top: 0 });
    }
  }, [selectedTranslationSubmissionId]);
  useEffect(() => {
    const result = TranslationGradeFetcher.data;
    const submittedId = handledTranslationGradeSubmissionId.current;
    if (
      TranslationGradeFetcher.state !== "idle"
      || !result?.success
      || !submittedId
      || result.submissionId !== submittedId
    ) return;
    handledTranslationGradeSubmissionId.current = null;
    setSelectedTranslationSubmissionId(result.nextSubmissionId ?? null);
    revalidator.revalidate();
  }, [TranslationGradeFetcher.data, TranslationGradeFetcher.state, revalidator]);
  const isModalOpen = Boolean(
    selectedStudentId
    || selectedActivityReview
    || selectedReviewProgress
    || selectedMockExamProgress
    || selectedLessonReview
    || isReminderDetailsOpen
    || pendingGrammarClass
    || pendingReviewClass
    || pendingAssessmentDialog
    || assessmentGradingAttempt
    || gradingAttemptId
    || workbookGradingAttemptId
    || selectedTranslationSubmissionId
    || (pendingGrammarClass && gradingComplete),
  );
  useModalScrollLock(isModalOpen || isLeaderboardOpen);
  const upcomingClasses = myClasses
    .flatMap((cls) => {
      const nextClassTime = getNextClassTime(cls.schedule);
      return nextClassTime ? [{ cls, nextClassTime }] : [];
    })
    .sort((a, b) => a.nextClassTime.getTime() - b.nextClassTime.getTime())
    .slice(0, 3);
  const pendingReviewClassIds = new Set(pendingReviews.map((attempt) => attempt.classId));
  const classesNeedingGrading = classSummaries.filter((cls) =>
    cls.pendingGrammarAttempts.length > 0
    || cls.pendingTranslationSubmissions.length > 0
    || cls.pendingHskPracticeSubmissions.length > 0
    || cls.pendingWorkbookAttempts.length > 0
    || cls.pendingAssessmentAttempts.length > 0
    || pendingReviewClassIds.has(cls.id),
  );
  const pendingGradingCount = classSummaries.reduce((total, cls) =>
    total
    + cls.pendingGrammarAttempts.length
    + cls.pendingTranslationSubmissions.length
    + cls.pendingHskPracticeSubmissions.length
    + cls.pendingWorkbookAttempts.length
    + cls.pendingAssessmentAttempts.reduce((count, item) => count + item.count, 0)
    + pendingReviews.filter((attempt) => attempt.classId === cls.id).length,
  0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.key]);

  useEffect(() => {
    if (!selectedStudentId && !selectedActivityReview && !selectedReviewProgress && !selectedMockExamProgress && !selectedLessonReview && !isReminderDetailsOpen && !pendingGrammarClassId && !pendingReviewClassId && !pendingAssessmentDialog && !assessmentGradingAttempt && !gradingAttemptId && !workbookGradingAttemptId && !selectedTranslationSubmissionId && !gradingComplete) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape"
        && gradeSubmitFetcher.state !== "submitting"
        && workbookGradeSubmitFetcher.state !== "submitting"
        && assessmentGradeSubmitFetcher.state === "idle"
        && TranslationGradeFetcher.state !== "submitting"
        && reviewGradingFetcher.state === "idle"
      ) {
        if (unsavedReviewCloseTarget) {
          setUnsavedReviewCloseTarget(null);
          return;
        }
        if (selectedReviewProgress && !closeReviewProgress()) return;
        if (pendingReviewClassId && !closePendingReviewModal()) return;
        setSelectedStudentId(null);
        setSelectedActivityReview(null);
        setSelectedReviewProgress(null);
        setSelectedMockExamProgress(null);
        setSelectedLessonReview(null);
        setIsReminderDetailsOpen(false);
        setPendingGrammarClassId(null);
        setPendingAssessmentDialog(null);
        setAssessmentGradingAttempt(null);
        setGradingAttemptId(null);
        setWorkbookGradingAttemptId(null);
        setSelectedTranslationSubmissionId(null);
        setGradingQueueIndex(null);
        setGradingComplete(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedStudentId, selectedActivityReview, selectedReviewProgress, selectedMockExamProgress, selectedLessonReview, isReminderDetailsOpen, pendingGrammarClassId, pendingReviewClassId, pendingAssessmentDialog, assessmentGradingAttempt, gradingAttemptId, workbookGradingAttemptId, selectedTranslationSubmissionId, gradingComplete, unsavedReviewCloseTarget, gradeSubmitFetcher.state, workbookGradeSubmitFetcher.state, assessmentGradeSubmitFetcher.state, TranslationGradeFetcher.state, reviewGradingFetcher.state, closePendingReviewModal, closeReviewProgress]);

  const gradingData = gradingFetcher.data?.attempt ? gradingFetcher.data : null;
  useEffect(() => {
    if (
      gradingFetcher.state !== "idle"
      || !gradingData
      || gradingData.attempt.id !== gradingAttemptId
      || initializedGradeAttemptId === gradingAttemptId
    ) return;
    const initialGrades = gradingData.attempt.results.map((result) => ({
      questionId: result.id,
      correct: result.autoCorrect,
      teacherFeedback: result.teacherFeedback,
    }));
    setGrades(initialGrades);
    setExpandedGrammarFeedbackIds((current) => {
      const next = new Set(current);
      initialGrades.forEach((grade) => {
        if (grade.teacherFeedback) next.add(`${gradingAttemptId}:${grade.questionId}`);
      });
      return next;
    });
    setInitializedGradeAttemptId(gradingAttemptId);
  }, [gradingData, gradingAttemptId, gradingFetcher.state, initializedGradeAttemptId]);

  useEffect(() => {
    const submission = gradeSubmitFetcher.data;
    if (
      gradeSubmitFetcher.state !== "idle"
      || !submission?.success
      || !submission.attemptId
      || submission.attemptId !== gradingAttemptId
      || handledGradeAttemptId.current === submission.attemptId
    ) return;

    handledGradeAttemptId.current = submission.attemptId;
    setInitializedGradeAttemptId(null);
    revalidator.revalidate();
    const nextIndex = (gradingQueueIndex ?? -1) + 1;
    const nextItem = gradingQueue[nextIndex];
    if (!nextItem) {
      setGradingAttemptId(null);
      setGradingQueueIndex(null);
      setGradingComplete(true);
      return;
    }

    setGradingQueueIndex(nextIndex);
    setGrammarQuestionFilter("all");
    setGrades([]);
    setGradingAttemptId(nextItem.attempt.id);
    gradingFetcher.load(`/teacher/courses/${nextItem.courseId}/lessons/${nextItem.attempt.lessonId}/students/${nextItem.attempt.userId}/grammar-history/attempts/${nextItem.attempt.id}`);
  }, [gradeSubmitFetcher.state, gradeSubmitFetcher.data, gradingAttemptId, gradingQueue, gradingQueueIndex, revalidator, gradingFetcher]);

  useEffect(() => {
    const submission = workbookGradeSubmitFetcher.data;
    if (
      workbookGradeSubmitFetcher.state !== "idle"
      || !submission?.success
      || !submission.attemptId
      || submission.attemptId !== workbookGradingAttemptId
      || handledWorkbookGradeAttemptId.current === submission.attemptId
    ) return;
    handledWorkbookGradeAttemptId.current = submission.attemptId;
    setWorkbookGradingAttemptId(null);
    revalidator.revalidate();
  }, [workbookGradeSubmitFetcher.data, workbookGradeSubmitFetcher.state, workbookGradingAttemptId, revalidator]);

  useEffect(() => {
    const submission = assessmentGradeSubmitFetcher.data;
    if (
      assessmentGradeSubmitFetcher.state !== "idle"
      || !submission?.success
      || !("attemptId" in submission)
      || !submission.attemptId
      || submission.attemptId !== assessmentGradingAttempt?.attemptId
      || handledAssessmentGradeAttemptId.current === submission.attemptId
    ) return;
    handledAssessmentGradeAttemptId.current = submission.attemptId;
    setAssessmentGradingAttempt(null);
    setAssessmentGradeSubmissionAttemptId(null);
    if (pendingAssessmentDialogItem?.attempts.length === 1) {
      setPendingAssessmentDialog(null);
    }
    revalidator.revalidate();
  }, [
    assessmentGradeSubmitFetcher.data,
    assessmentGradeSubmitFetcher.state,
    assessmentGradingAttempt,
    pendingAssessmentDialogItem,
    revalidator,
  ]);

  const reminderRows = selectedClass && selectedLesson
    ? selectedClass.activityData.flatMap((student) => {
        const missing = student.lessons
          .filter((lesson) => lesson.order <= selectedLesson.order)
          .flatMap((lesson) => lesson.activities
            .filter((activity) => activity.status === "missing" || activity.status === "partial")
            .map((activity) => ({
              lessonTitle: lesson.title,
              lessonOrder: lesson.displayOrder,
              activity: DASHBOARD_ACTIVITIES.find((item) => item.tab === activity.tab)?.label ?? activity.tab,
              percent: activity.percent,
              isPast: lesson.order < selectedLesson.order,
            })));
        return missing.length ? [{ student, missing }] : [];
      })
    : [];
  const reminderLessonOptions = selectedClass && selectedLesson
    ? selectedClass.lessons.filter((lesson) => lesson.order <= selectedLesson.order)
    : [];
  const visibleReminderRows = reminderLessonFilter === "all"
    ? reminderRows
    : reminderRows.flatMap((row) => {
        const missing = row.missing.filter((item) => String(item.lessonOrder) === reminderLessonFilter);
        return missing.length ? [{ ...row, missing }] : [];
      });
  const visibleDashboardReminderRows = reminderRows.filter(({ student }) =>
    (student.student.name ?? student.student.email)
      .toLocaleLowerCase("vi")
      .includes(reminderSearch.trim().toLocaleLowerCase("vi")),
  );
  const reminderMissingCount = reminderRows.reduce((total, row) => total + row.missing.length, 0);
  const allVisibleReminderRowsExpanded = visibleReminderRows.length > 0
    && visibleReminderRows.every(({ student }) => expandedReminderStudentIds.has(student.student.id));
  const copyReminderMessage = async (studentName: string, missing: typeof reminderRows[number]["missing"]) => {
    const missingByLesson = new Map<number, typeof missing>();
    for (const item of missing) {
      const lessonItems = missingByLesson.get(item.lessonOrder) ?? [];
      lessonItems.push(item);
      missingByLesson.set(item.lessonOrder, lessonItems);
    }

    const message = [
      `Chào ${studentName}, em cần hoàn thành thêm các nội dung sau:`,
      ...[...missingByLesson].map(([lessonOrder, items]) =>
        `- Bài ${lessonOrder}: ${items[0].lessonTitle} — ${[...new Set(items.map(({ activity }) => activity))].join(", ")}`
      ),
    ].join("\n");

    try {
      await window.navigator.clipboard.writeText(message);
      toast.success(`Đã sao chép lời nhắc cho ${studentName}.`);
    } catch {
      toast.error("Không thể sao chép lời nhắc. Hãy kiểm tra quyền clipboard của trình duyệt.");
    }
  };
  const updateGrade = (questionId: string, patch: Partial<TeacherGrammarGrade>) => {
    setGrades((current) => current.map((grade) => grade.questionId === questionId ? { ...grade, ...patch } : grade));
  };
  const grammarQuestionFilterCounts = {
    all: gradingData?.attempt.results.length ?? 0,
    correct: grades.filter((grade) => grade.correct).length,
    incorrect: grades.filter((grade) => !grade.correct).length,
  };
  const visibleGrammarResults = gradingData?.attempt.results
    .map((result, index) => ({ result, index, grade: grades.find((item) => item.questionId === result.id) }))
    .filter(({ grade }) => grammarQuestionFilter === "all" || grade?.correct === (grammarQuestionFilter === "correct")) ?? [];
  const openGradingAttempt = (courseId: string, attempt: PendingGrammarAttempt, queueIndex: number) => {
    setGradingQueueIndex(queueIndex);
    setGradingAttemptId(attempt.id);
    setGrammarQuestionFilter("all");
    setInitializedGradeAttemptId(null);
    setGrades([]);
    gradingFetcher.load(`/teacher/courses/${courseId}/lessons/${attempt.lessonId}/students/${attempt.userId}/grammar-history/attempts/${attempt.id}`);
  };
  const startGradingQueue = (
    classId: string,
    courseId: string,
    attempts: PendingGrammarAttempt[],
    selectedAttempt: PendingGrammarAttempt,
  ) => {
    const selectedIndex = attempts.findIndex((attempt) => attempt.id === selectedAttempt.id);
    const orderedAttempts = selectedIndex < 0
      ? attempts
      : [...attempts.slice(selectedIndex), ...attempts.slice(0, selectedIndex)];
    setPendingGrammarClassId(classId);
    setGradingQueue(orderedAttempts.map((attempt) => ({ courseId, attempt })));
    setGradingComplete(false);
    openGradingAttempt(courseId, selectedAttempt, 0);
  };
  const openWorkbookGradingAttempt = (
    courseId: string,
    lessonId: string,
    studentId: string,
    attemptId: string,
  ) => {
    handledWorkbookGradeAttemptId.current = null;
    setWorkbookGradingAttemptId(attemptId);
    workbookGradingFetcher.load(
      `/teacher/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/students/${encodeURIComponent(studentId)}/workbook-history/attempts/${encodeURIComponent(attemptId)}`,
    );
  };
  const openAssessmentGradingAttempt = (
    classId: string,
    courseId: string,
    assessmentId: string,
    studentId: string,
    attemptId: string,
  ) => {
    setAssessmentGradeSubmissionAttemptId(null);
    setAssessmentGradingAttempt({ classId, courseId, assessmentId, studentId, attemptId });
    assessmentGradingFetcher.load(
      `/teacher/courses/${encodeURIComponent(courseId)}/progress/assessments/${encodeURIComponent(assessmentId)}?classId=${encodeURIComponent(classId)}&attemptId=${encodeURIComponent(attemptId)}`,
    );
  };

  useEffect(() => {
    if (!initialGradeAttemptId) {
      handledInitialGradeNavigationKey.current = null;
      return;
    }
    if (handledInitialGradeNavigationKey.current === location.key) return;
    const ownerClass = classSummaries.find((cls) =>
      cls.pendingGrammarAttempts.some((attempt) => attempt.id === initialGradeAttemptId)
    );
    if (ownerClass) {
      const selectedAttempt = ownerClass.pendingGrammarAttempts.find((attempt) => attempt.id === initialGradeAttemptId);
      if (!selectedAttempt) return;
      handledInitialGradeNavigationKey.current = location.key;
      setSelectedClassId(ownerClass.id);
      startGradingQueue(ownerClass.id, ownerClass.courseId, ownerClass.pendingGrammarAttempts, selectedAttempt);
    } else if (initialGrammarAttempt?.attempt.id === initialGradeAttemptId) {
      handledInitialGradeNavigationKey.current = location.key;
      setSelectedClassId(initialGrammarAttempt.classId);
      setPendingGrammarClassId(null);
      setGradingQueue([]);
      openGradingAttempt(initialGrammarAttempt.courseId, initialGrammarAttempt.attempt, 0);
    } else {
      handledInitialGradeNavigationKey.current = location.key;
      const searchParams = new URLSearchParams(location.search);
      searchParams.delete("gradeAttemptId");
      navigate(
        { pathname: location.pathname, search: searchParams.toString() ? `?${searchParams}` : "" },
        { replace: true },
      );
      return;
    }

    const searchParams = new URLSearchParams(location.search);
    searchParams.delete("gradeAttemptId");
    navigate(
      { pathname: location.pathname, search: searchParams.toString() ? `?${searchParams}` : "" },
      { replace: true },
    );
  }, [classSummaries, initialGrammarAttempt, initialGradeAttemptId, location.key, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (!initialWorkbookAttemptId || handledInitialWorkbookAttemptId.current === initialWorkbookAttemptId) return;
    handledInitialWorkbookAttemptId.current = initialWorkbookAttemptId;
    if (initialWorkbookTargetUrl) {
      handledWorkbookGradeAttemptId.current = null;
      setWorkbookGradingAttemptId(initialWorkbookAttemptId);
      workbookGradingFetcher.load(initialWorkbookTargetUrl);
    }

    const searchParams = new URLSearchParams(location.search);
    searchParams.delete("gradeWorkbookAttemptId");
    navigate(
      { pathname: location.pathname, search: searchParams.toString() ? `?${searchParams}` : "" },
      { replace: true },
    );
  }, [initialWorkbookAttemptId, initialWorkbookTargetUrl, location.pathname, location.search, navigate, workbookGradingFetcher]);

  useEffect(() => {
    const requestedSubmissionId = new URLSearchParams(location.search).get("gradeTranslationId");
    if (!requestedSubmissionId) {
      handledInitialTranslationNavigationKey.current = null;
      return;
    }
    if (handledInitialTranslationNavigationKey.current === location.key) return;
    if (initialTranslationSubmissionId !== requestedSubmissionId) return;
    handledInitialTranslationNavigationKey.current = location.key;

    if (initialTranslationSubmission?.id === requestedSubmissionId) {
      setSelectedTranslationSubmissionId(initialTranslationSubmission.id);
    } else {
      setSelectedTranslationSubmissionId(null);
    }

    const searchParams = new URLSearchParams(location.search);
    searchParams.delete("gradeTranslationId");
    navigate(
      { pathname: location.pathname, search: searchParams.toString() ? `?${searchParams}` : "" },
      { replace: true },
    );
  }, [initialTranslationSubmissionId, initialTranslationSubmission, location.key, location.pathname, location.search, navigate]);

  return (
    <AppShell user={user}>
      <div className="mx-auto w-full max-w-[1280px] space-y-5 pb-28">
        <div className="flex min-h-10 items-center justify-between gap-4 border-b border-border/70 pb-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Cổng giáo viên</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-foreground">{isProgressRoute ? "Tiến độ & Nhắc nhở" : "Bảng điều khiển"}</span>
            {!isProgressRoute && <span className="hidden text-muted-foreground/50 sm:inline" aria-hidden="true">·</span>}
            {!isProgressRoute && <span className="hidden sm:inline">
              {new Intl.DateTimeFormat("vi-VN", {
                weekday: "long",
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                timeZone: "Asia/Ho_Chi_Minh",
              }).format(new Date())}
            </span>}
          </div>
          <span className="hidden h-9 w-9 items-center justify-center rounded-lg border bg-card text-muted-foreground sm:inline-flex" aria-hidden="true">
            <CalendarDays className="h-4 w-4" />
          </span>
        </div>

        {isProgressRoute ? (
          <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold leading-8 tracking-tight text-foreground">Tiến độ &amp; Nhắc nhở</h1>
              <p className="mt-1 text-[13px] text-muted-foreground">Theo dõi mức độ hoàn thành bài học và những nội dung học viên cần bổ sung.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchableDropdown
                id="progress-class-selector"
                label="Chọn lớp theo dõi tiến độ"
                placeholder="Chọn lớp"
                searchPlaceholder="Tìm lớp học..."
                options={classSummaries.map((classSummary) => ({
                  value: classSummary.id,
                  label: `${classSummary.name} · ${classSummary.course.title}`,
                }))}
                value={selectedClass?.id ?? ""}
                onChange={(value) => {
                  setSelectedClassId(value);
                  setSelectedLessonId(null);
                  setSelectedReviewId(null);
                  setSelectedMockExamId(null);
                  setProgressView("overview");
                  setReminderSearch("");
                }}
                className="w-full min-w-0 sm:w-[18rem]"
                triggerClassName="h-[38px] rounded-lg border-border bg-card text-[13px] font-semibold shadow-sm transition-colors hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-primary/30"
                contentClassName="min-w-0 rounded-xl border-border/80 p-1.5 shadow-lg"
              />
            </div>
          </header>
        ) : (
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold leading-8 tracking-tight text-foreground">Bảng điều khiển giáo viên</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">Theo dõi tiến độ lớp học và những việc cần xử lý.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to={`/teacher/attendance?date=${getVietnameseDateString()}`}
              className="inline-flex h-[38px] items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-[13px] font-medium text-foreground shadow-sm transition-colors hover:bg-muted"
            >
              <ClipboardList className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Điểm danh hôm nay
            </Link>
            <Link
              to="/teacher/leave-requests"
              className="inline-flex h-[38px] items-center gap-2 rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tạo yêu cầu nghỉ
            </Link>
          </div>
        </header>
        )}

        {isProgressRoute && selectedClass && (
          <section aria-label="Tổng quan tiến độ lớp" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-medium text-muted-foreground">Sĩ số lớp đang xem</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-foreground">{selectedClass.activityData.length}</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-medium text-muted-foreground">Tiến độ trung bình lớp</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-primary">{selectedClass.overallPercent}%</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-medium text-muted-foreground">Học viên cần nhắc</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-destructive">
                {reminderRows.length}/{selectedClass.activityData.length}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-medium text-muted-foreground">Mốc bài đang đối chiếu</p>
              <p className="mt-1 text-[22px] font-bold text-foreground">{selectedLesson ? `Bài ${selectedLesson.displayOrder}` : "Chưa có bài"}</p>
            </div>
          </section>
        )}

        {!isProgressRoute && (
        <section aria-label="Thống kê tổng quan giáo viên" className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Link
            to="/teacher/courses"
            className="group rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">Khóa học của tôi</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </span>
            </span>
            <span className="mt-2 block text-2xl font-bold leading-none tabular-nums text-foreground">{myCourses.length}</span>
            <span className="mt-1.5 block truncate text-[11px] text-muted-foreground">
              {myCourses.map((course) => course.title).join(" · ") || "Chưa có khóa học"}
            </span>
          </Link>
          <Link
            to="/teacher/courses"
            className="group rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">Lớp đang phụ trách</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </span>
            </span>
            <span className="mt-2 block text-2xl font-bold leading-none tabular-nums text-foreground">{myClasses.length}</span>
            <span className="mt-1.5 block text-[11px] text-muted-foreground">Lớp đang giảng dạy</span>
          </Link>
          <button
            type="button"
            onClick={() => navigate(selectedClass
              ? `/teacher/progress?classId=${encodeURIComponent(selectedClass.id)}`
              : "/teacher/progress")}
            className="group rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">Tổng học viên</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
            </span>
            <span className="mt-2 block text-2xl font-bold leading-none tabular-nums text-foreground">{totalStudents}</span>
            <span className="mt-1.5 block text-[11px] text-muted-foreground">Trên {myClasses.length} lớp phụ trách</span>
          </button>
          <button
            type="button"
            onClick={() => {
              document.getElementById("myClassesSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            className="group rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">Tổng bài học</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              </span>
            </span>
            <span className="mt-2 block text-2xl font-bold leading-none tabular-nums text-foreground">{totalLessons}</span>
            <span className="mt-1.5 block text-[11px] font-medium text-primary">
              {pendingGradingCount > 0 ? `${pendingGradingCount} bài cần xử lý` : "Không có bài cần chấm"}
            </span>
          </button>
        </section>
        )}

        {!isProgressRoute && <section id="upcomingScheduleSection" aria-labelledby="upcoming-schedule-heading" className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <h2 id="upcoming-schedule-heading" className="text-[15px] font-bold">Lịch giảng dạy sắp tới</h2>
            </div>
            <Link to="/teacher/schedule" className="inline-flex items-center gap-1 self-start text-xs font-semibold text-primary hover:underline sm:self-auto">
              Xem lịch dạy <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          {upcomingClasses.length > 0 ? (
            <>
              {(() => {
                const { cls } = upcomingClasses[0];
                return (
                  <div className="flex flex-col gap-4 rounded-xl border bg-muted/20 p-4 transition-colors hover:border-muted-foreground/30 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[11px] font-semibold text-primary">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                          Buổi học tiếp theo: {formatNextClass(cls.schedule)}
                        </span>
                        <span className="text-xs font-medium text-muted-foreground">HSK {cls.course.hskLevel} · {cls.enrollments.length} học viên</span>
                      </div>
                      <h3 className="text-[15px] font-bold leading-snug">{cls.name}</h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          {formatSchedule(cls.schedule)}
                        </span>
                        <span>Buổi học tiếp theo: <strong className="font-semibold text-foreground">{formatNextClass(cls.schedule)}</strong></span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Link to={`/teacher/attendance?classId=${encodeURIComponent(cls.id)}&date=${getVietnameseDateString()}`} className="inline-flex h-[38px] items-center gap-1.5 rounded-lg bg-primary px-3.5 text-[13px] font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90">
                        <ClipboardList className="h-4 w-4" aria-hidden="true" />
                        Điểm danh ca này
                      </Link>
                      <button
                        type="button"
                        onClick={() => navigate(`/teacher/progress?classId=${encodeURIComponent(cls.id)}`)}
                        className="h-[38px] rounded-lg border bg-card px-3.5 text-[13px] font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        Tiến độ lớp
                      </button>
                    </div>
                  </div>
                );
              })()}
              {upcomingClasses.length > 1 && (
                <div className="grid gap-2.5 pt-1 md:grid-cols-2">
                  {upcomingClasses.slice(1).map(({ cls }) => (
                    <div key={cls.id} className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3.5 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{cls.name}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {formatNextClass(cls.schedule)} · {formatSchedule(cls.schedule)} · HSK {cls.course.hskLevel}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/teacher/progress?classId=${encodeURIComponent(cls.id)}`)}
                        className="shrink-0 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        Chi tiết <ArrowUpRight className="inline h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              Chưa có lịch giảng dạy sắp tới.
            </p>
          )}
        </section>}

        {classSummaries.length > 0 ? (
          <>
            {!isProgressRoute && <section id="myClassesSection" className="scroll-mt-6 space-y-4" aria-labelledby="classes-heading">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 id="classes-heading" className="text-lg font-bold tracking-tight">Bài cần chấm</h2>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                  <Link to="/teacher/courses" className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
                    Xem tất cả <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
              {classesNeedingGrading.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {classesNeedingGrading.map((cls) => {
                    const selected = cls.id === selectedClass?.id;
                    const pendingCount = cls.pendingGrammarAttempts.length
                      + cls.pendingTranslationSubmissions.length
                      + cls.pendingHskPracticeSubmissions.length
                      + cls.pendingWorkbookAttempts.length;
                    const classPendingReviews = pendingReviews.filter((attempt) => attempt.classId === cls.id);
                    const classPendingAssessments = cls.pendingAssessmentAttempts;
                    return (
                      <article
                        key={cls.id}
                        className={`flex h-full flex-col justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm transition-colors hover:border-primary/30 ${selected ? "border-primary/40 ring-1 ring-primary/20" : ""}`}
                      >
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => navigate(`/teacher/progress?classId=${encodeURIComponent(cls.id)}`)}
                          className="w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="flex items-start justify-between gap-3">
                            <span className="line-clamp-2 text-sm font-bold leading-snug text-foreground transition-colors hover:text-primary">{cls.name}</span>
                            <span className="shrink-0 rounded-md border border-primary/15 bg-primary/5 px-2 py-0.5 text-[11px] font-bold tabular-nums text-primary">
                              {cls.overallPercent}%
                            </span>
                          </span>
                          <span className="mt-2 block truncate text-xs font-medium text-muted-foreground">{cls.course.title} · HSK {cls.course.hskLevel}</span>
                          <span className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${cls.overallPercent}%` }} />
                          </span>
                          <span className="mt-3 block text-xs text-muted-foreground">{cls.enrollments.length} học viên · {cls.lessons.length} bài học</span>
                        </button>
                        <div className="space-y-2 border-t border-border/70 pt-3">
                          {pendingCount > 0 && (
                            <div className="flex min-h-[34px] items-center justify-between gap-2">
                              <span className="text-xs font-medium text-muted-foreground">Bài tập</span>
                              <Button
                                type="button"
                                aria-label={`Cần chấm ${pendingCount} bài của lớp ${cls.name}`}
                                onClick={() => {
                                  setPendingGrammarClassId(cls.id);
                                  setPendingGradingTab(
                                    cls.pendingGrammarAttempts.length > 0
                                      ? "grammar"
                                      : cls.pendingTranslationSubmissions.length > 0
                                        ? "translation"
                                        : cls.pendingHskPracticeSubmissions.length > 0
                                          ? "hskPractice"
                                          : "workbook",
                                  );
                                  setGradingQueue(cls.pendingGrammarAttempts.map((attempt) => ({ courseId: cls.courseId, attempt })));
                                  setGradingQueueIndex(null);
                                  setGradingComplete(false);
                                }}
                                className="h-[34px] w-36 justify-center px-3 text-xs"
                              >
                                <ClipboardList className="mr-1.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">Cần chấm {pendingCount} bài</span>
                              </Button>
                            </div>
                          )}
                          {classPendingReviews.length > 0 && (
                            <div className="flex min-h-[34px] items-center justify-between gap-2">
                              <span className="text-xs font-medium text-muted-foreground">Ôn tập</span>
                              <Button
                                type="button"
                                aria-label={`Cần chấm ${classPendingReviews.length} bài ôn tập của lớp ${cls.name}`}
                                onClick={() => setPendingReviewClassId(cls.id)}
                                className="h-[34px] w-36 justify-center px-3 text-xs"
                              >
                                <ClipboardList className="mr-1.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">Cần chấm {classPendingReviews.length} bài</span>
                              </Button>
                            </div>
                          )}
                          {classPendingAssessments.map((assessment) => (
                            <div key={assessment.assessmentId} className="flex min-h-[34px] items-center justify-between gap-2">
                              <span className="min-w-0 truncate text-xs font-medium text-muted-foreground" title={assessment.title}>
                                {assessment.title}
                              </span>
                              <Button
                                type="button"
                                aria-haspopup="dialog"
                                aria-label={`Chấm ${assessment.count} lượt làm ${assessment.title} của lớp ${cls.name}`}
                                onClick={() => setPendingAssessmentDialog({
                                  classId: cls.id,
                                  assessmentId: assessment.assessmentId,
                                })}
                                className="h-[34px] w-36 shrink-0 justify-center px-3 text-xs"
                              >
                                <ClipboardList className="mr-1.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate">Chấm {assessment.count} lượt</span>
                              </Button>
                            </div>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed bg-card px-5 py-8 text-center">
                  <p className="text-sm font-semibold">Hiện không có lớp nào có bài đang chờ chấm.</p>
                </div>
              )}
            </section>}

            {isProgressRoute && selectedClass && (
              <>
                <Card id="class-progress-section" className="scroll-mt-6">
                  <CardContent className="pt-5 sm:pt-5">
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-semibold">Tiến độ học tập · {selectedClass.name}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{selectedClass.course.title} · {selectedClass.activityData.length} học viên</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Xếp theo số hoạt động hoàn thành giảm dần{progressView === "lesson" && selectedLesson ? ` trong Bài ${selectedLesson.displayOrder}` : ""}
                        </p>
                      </div>
                      <div className="flex rounded-lg bg-muted p-1" role="tablist" aria-label="Cách xem tiến độ lớp">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={progressView === "overview"}
                          onClick={() => {
                            setProgressView("overview");
                            setSelectedReviewId(null);
                          }}
                          className={`rounded-md px-3 py-1.5 text-sm ${progressView === "overview" ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                        >
                          Tổng quan {selectedClass.courseItems.length} mục
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={progressView === "lesson"}
                          onClick={() => setProgressView("lesson")}
                          className={`rounded-md px-3 py-1.5 text-sm ${progressView === "lesson" ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                        >
                          Chi tiết từng bài
                        </button>
                      </div>
                    </div>

                    {selectedClass.courseItems.length === 0 ? (
                      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Khóa học này chưa có nội dung để theo dõi.</p>
                    ) : selectedClass.activityData.length === 0 ? (
                      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Lớp này chưa có học viên.</p>
                    ) : progressView === "overview" ? (
                      <div className="overflow-x-auto rounded-lg border">
                        <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-sm">
                          <thead className="bg-muted/50 text-xs text-muted-foreground">
                            <tr>
                              <th scope="col" className="sticky left-0 z-10 min-w-44 bg-muted/95 px-3 py-3 font-medium">Học viên</th>
                              {selectedClass.courseItems.map((item) => (
                                <th scope="col" key={`${item.kind}:${item.id}`} className={`px-1 py-2 text-center font-medium ${item.kind === "mockExam" || item.kind === "assessment" ? "min-w-20" : "min-w-16"}`}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (item.kind === "review") {
                                        setProgressView("lesson");
                                        setSelectedReviewId(item.id);
                                        return;
                                      }
                                      if (item.kind === "mockExam") {
                                        navigate(`/teacher/courses/${selectedClass.courseId}/progress/mock-exams/${item.id}?classId=${encodeURIComponent(selectedClass.id)}`);
                                        return;
                                      }
                                      if (item.kind === "assessment") {
                                        navigate(`/teacher/courses/${selectedClass.courseId}/progress/assessments/${item.id}?classId=${encodeURIComponent(selectedClass.id)}`);
                                        return;
                                      }
                                      setSelectedLessonId(item.id);
                                      setSelectedReviewId(null);
                                      setProgressView("lesson");
                                    }}
                                    className="rounded px-1.5 py-1 hover:bg-background hover:text-primary"
                                    title={`Xem chi tiết ${item.kind === "lesson" ? `Bài ${item.displayOrder}` : item.label} · ${item.title}`}
                                  >
                                    {item.kind === "lesson" ? `B${item.displayOrder}` : item.label}
                                  </button>
                                </th>
                              ))}
                              <th scope="col" className="min-w-20 px-3 py-3 text-right font-medium">Trung bình</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sortedActivityData.map((student) => {
                              const lessonScores = student.lessons.map((lesson) => getLessonProgress(lesson.activities));
                              const reviewScores = student.reviews.map((review) => ({
                                percent: review.percentage ?? 0,
                                total: review.percentage !== null && selectedClass.courseItems.some((item) => item.kind === "review" && item.id === review.id && item.questionCount > 0) ? 1 : 0,
                              }));
                              const mockExamScores = student.mockExams.map((exam) => ({
                                percent: exam.latest?.percentage ?? 0,
                                total: exam.questionCount > 0 ? 1 : 0,
                              }));
                              const assessmentScores = student.assessments.map((assessment) => ({
                                percent: assessment.latest?.percentage ?? 0,
                                total: assessment.questionCount > 0 && assessment.latest?.percentage != null ? 1 : 0,
                              }));
                              const allScores = [...lessonScores, ...reviewScores, ...mockExamScores, ...assessmentScores];
                              const total = allScores.reduce((sum, item) => sum + (item.total ? item.percent : 0), 0);
                              const totalAvailable = allScores.filter((item) => item.total > 0).length;
                              const average = totalAvailable ? Math.round(total / totalAvailable) : 0;
                              return (
                                <tr key={student.student.id} className="border-t">
                                  <th scope="row" className="sticky left-0 z-10 border-t bg-background px-3 py-2 text-left">
                                    <button type="button" onClick={() => setSelectedStudentId(student.student.id)} className="font-medium hover:text-primary hover:underline">
                                      {student.student.name ?? student.student.email}
                                    </button>
                                    <span className="block text-xs font-normal text-muted-foreground">
                                      {student.lastActivityAt
                                        ? `Hoạt động ${new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(student.lastActivityAt))}`
                                        : "Chưa có hoạt động"}
                                    </span>
                                  </th>
                                  {selectedClass.courseItems.map((item) => {
                                    if (item.kind === "review") {
                                      const review = student.reviews.find((entry) => entry.id === item.id);
                                      return (
                                        <td key={`review:${item.id}`} className="border-t px-1 py-2 text-center">
                                          {item.questionCount === 0 ? (
                                            <span className="text-muted-foreground">—</span>
                                          ) : review?.hasAttempt ? (
                                            <button
                                              type="button"
                                              aria-haspopup="dialog"
                                              aria-label={`Xem các lượt làm ${item.label} của ${student.student.name ?? student.student.email}`}
                                              onClick={() => openReviewProgress(item, student.student)}
                                              title={`${item.label}: ${review.status === "RETURNED" ? `${review.percentage}%` : review.status === "GRADED" ? "Đã chấm · chờ trả" : "Nhấn để chấm bài"}`}
                                              className={`min-w-12 cursor-pointer rounded-md px-1.5 py-2 text-xs font-semibold transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${review.percentage == null ? "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200" : lessonProgressTone(review.percentage)}`}
                                            >
                                              {review.percentage != null
                                                ? `${review.percentage}%`
                                                : review.status === "GRADED"
                                                  ? "Chờ trả"
                                                  : "Chờ chấm"}
                                            </button>
                                          ) : (
                                            <span className="inline-flex min-w-12 justify-center rounded-md px-1.5 py-2 text-xs font-semibold text-muted-foreground">
                                              —
                                            </span>
                                          )}
                                        </td>
                                      );
                                    }
                                    if (item.kind === "mockExam") {
                                      const exam = student.mockExams.find((entry) => entry.id === item.id);
                                      const latest = exam?.latest;
                                      const status = latest?.status === "IN_PROGRESS"
                                        ? "Đang làm"
                                        : latest?.percentage != null
                                          ? `${Math.round(latest.percentage)}%`
                                          : latest
                                            ? "Đã nộp"
                                            : "Chưa làm";
                                      return (
                                        <td key={`mockExam:${item.id}`} className="border-t px-1 py-2 text-center">
                                          {item.questionCount === 0 ? (
                                            <span className="text-muted-foreground">—</span>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => navigate(`/teacher/courses/${selectedClass.courseId}/progress/mock-exams/${item.id}?classId=${encodeURIComponent(selectedClass.id)}`)}
                                              title={`${item.title}: ${status}${exam?.attemptCount ? ` · ${exam.attemptCount} lượt làm` : ""}`}
                                              className={`min-w-16 rounded-md px-1.5 py-2 text-xs font-semibold ${lessonProgressTone(latest?.percentage ?? 0)}`}
                                            >
                                              <span className="block">{status}</span>
                                              {exam?.attemptCount ? <span className="block text-[10px] font-normal">Lần {latest?.attemptNumber}</span> : null}
                                            </button>
                                          )}
                                        </td>
                                      );
                                    }
                                    if (item.kind === "assessment") {
                                      const assessment = student.assessments.find((entry) => entry.id === item.id);
                                      const latest = assessment?.latest;
                                      const isPending = Boolean(assessment?.pendingAttemptId);
                                      const status = !latest
                                        ? "Chưa làm"
                                        : isPending
                                          ? "Chờ chấm"
                                          : latest.status === "IN_PROGRESS"
                                            ? "Đang làm"
                                            : latest.percentage != null
                                              ? `${Math.round(latest.percentage)}%`
                                              : "Đã nộp";
                                      const targetAttemptId = assessment?.targetAttemptId;
                                      return (
                                        <td key={`assessment:${item.id}`} className="border-t px-1 py-2 text-center">
                                          {item.questionCount === 0 ? (
                                            <span className="text-muted-foreground">—</span>
                                          ) : latest ? (
                                            <button
                                              type="button"
                                              aria-haspopup={isPending && targetAttemptId ? "dialog" : undefined}
                                              onClick={() => {
                                                if (isPending && targetAttemptId) {
                                                  openAssessmentGradingAttempt(
                                                    selectedClass.id,
                                                    selectedClass.courseId,
                                                    item.id,
                                                    student.student.id,
                                                    targetAttemptId,
                                                  );
                                                  return;
                                                }
                                                navigate(
                                                  `/teacher/courses/${selectedClass.courseId}/progress/assessments/${item.id}?classId=${encodeURIComponent(selectedClass.id)}${targetAttemptId ? `&attemptId=${encodeURIComponent(targetAttemptId)}` : ""}`,
                                                );
                                              }}
                                              title={`${item.title}: ${status}${assessment?.attemptCount ? ` · ${assessment.attemptCount} lượt làm` : ""}`}
                                              className={`min-w-16 rounded-md px-1.5 py-2 text-xs font-semibold ${isPending ? "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200" : lessonProgressTone(latest.percentage ?? 0)}`}
                                            >
                                              <span className="block">{status}</span>
                                              {assessment?.attemptCount ? (
                                                <span className="block text-[10px] font-normal">
                                                  Lần {assessment.pendingAttemptNumber ?? latest.attemptNumber}
                                                </span>
                                              ) : null}
                                            </button>
                                          ) : (
                                            <span className="inline-flex min-w-16 justify-center rounded-md px-1.5 py-2 text-xs font-semibold text-muted-foreground">—</span>
                                          )}
                                        </td>
                                      );
                                    }
                                    const lesson = student.lessons.find((entry) => entry.id === item.id);
                                    const progress = lesson ? getLessonProgress(lesson.activities) : { percent: 0, total: 0 };
                                    const hasPendingGrade = lesson?.activities.some((activity) => activity.status === "waiting") ?? false;
                                    return (
                                      <td key={`lesson:${item.id}`} className="border-t px-1 py-2 text-center">
                                        {progress.total === 0 ? (
                                          <span className="text-muted-foreground">—</span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedLessonId(item.id);
                                              setProgressView("lesson");
                                            }}
                                            title={`${item.title}: ${progress.percent}%${hasPendingGrade ? " · Có bài chờ chấm" : ""}`}
                                            className={`relative min-w-12 rounded-md px-1.5 py-2 text-xs font-semibold ${lessonProgressTone(progress.percent)}`}
                                          >
                                            {progress.percent}%
                                            {hasPendingGrade && <span className="ml-0.5 text-[10px] text-blue-700 dark:text-blue-300">✎</span>}
                                          </button>
                                        )}
                                      </td>
                                    );
                                  })}
                                  <td className="border-t px-3 py-2 text-right font-semibold tabular-nums">{average}%</td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot className="bg-muted/30 text-xs text-muted-foreground">
                            <tr>
                              <th scope="row" className="sticky left-0 bg-muted/95 px-3 py-2 text-left font-medium">Trung bình lớp</th>
                              {selectedClass.courseItems.map((item) => {
                                if (item.kind === "review") {
                                  const scores = selectedClass.activityData
                                    .map((student) => student.reviews.find((review) => review.id === item.id))
                                    .filter((review) => review?.percentage != null && item.questionCount > 0);
                                  const average = scores.length ? Math.round(scores.reduce((sum, review) => sum + (review?.percentage ?? 0), 0) / scores.length) : null;
                                  return <td key={`review:${item.id}`} className="px-1 py-2 text-center">{average === null ? "—" : `${average}%`}</td>;
                                }
                                if (item.kind === "mockExam") {
                                  const scores = selectedClass.activityData
                                    .map((student) => student.mockExams.find((exam) => exam.id === item.id))
                                    .filter((exam) => exam && item.questionCount > 0);
                                  const average = scores.length
                                    ? Math.round(scores.reduce((sum, exam) => sum + (exam?.latest?.percentage ?? 0), 0) / scores.length)
                                    : null;
                                  return <td key={`mockExam:${item.id}`} className="px-1 py-2 text-center">{average === null ? "—" : `${average}%`}</td>;
                                }
                                if (item.kind === "assessment") {
                                  const scores = selectedClass.activityData
                                    .map((student) => student.assessments.find((assessment) => assessment.id === item.id))
                                    .filter((assessment) => assessment?.latest?.percentage != null && item.questionCount > 0);
                                  const average = scores.length
                                    ? Math.round(scores.reduce((sum, assessment) => sum + (assessment?.latest?.percentage ?? 0), 0) / scores.length)
                                    : null;
                                  return <td key={`assessment:${item.id}`} className="px-1 py-2 text-center">{average === null ? "—" : `${average}%`}</td>;
                                }
                                const scores = selectedClass.activityData
                                  .map((student) => getLessonProgress(student.lessons.find((lesson) => lesson.id === item.id)?.activities ?? []))
                                  .filter((item) => item.total > 0);
                                const average = scores.length ? Math.round(scores.reduce((sum, item) => sum + item.percent, 0) / scores.length) : null;
                                return <td key={`lesson:${item.id}`} className="px-1 py-2 text-center">{average === null ? "—" : `${average}%`}</td>;
                              })}
                              <td />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ) : (
                      <>
                        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-2" aria-label="Chọn nội dung">
                          {selectedClass.courseItems.map((item) => {
                            if (item.kind === "review") {
                              return (
                                <button
                                  key={`review:${item.id}`}
                                  type="button"
                                  aria-pressed={selectedReviewId === item.id}
                                  onClick={() => {
                                    setSelectedReviewId(item.id);
                                    setSelectedMockExamId(null);
                                  }}
                                  className={`shrink-0 rounded-md border px-3 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedReviewId === item.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                                  title={item.title}
                                >
                                  {item.label}
                                </button>
                              );
                            }
                            if (item.kind === "mockExam") {
                              return (
                                <button
                                  key={`mockExam:${item.id}`}
                                  type="button"
                                  aria-pressed={selectedMockExamId === item.id}
                                  onClick={() => {
                                    setSelectedMockExamId(item.id);
                                    setSelectedReviewId(null);
                                  }}
                                  className={`shrink-0 rounded-md border px-3 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedMockExamId === item.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                                  title={item.title}
                                >
                                  {item.label}
                                </button>
                              );
                            }
                            if (item.kind === "assessment") {
                              return (
                                <button
                                  key={`assessment:${item.id}`}
                                  type="button"
                                  onClick={() => navigate(`/teacher/courses/${selectedClass.courseId}/progress/assessments/${item.id}?classId=${encodeURIComponent(selectedClass.id)}`)}
                                  className="shrink-0 rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
                                  title={`Mở tiến độ ${item.title}`}
                                >
                                  {item.label}
                                </button>
                              );
                            }
                            const lesson = item;
                            const hasGaps = selectedClass.activityData.some((student) =>
                              student.lessons.find((item) => item.id === lesson.id)?.activities.some((activity) => activity.status === "missing" || activity.status === "partial"),
                            );
                            return (
                              <button
                                key={lesson.id}
                                type="button"
                                aria-pressed={selectedReviewId === null && selectedMockExamId === null && selectedLesson?.id === lesson.id}
                                onClick={() => {
                                  setSelectedLessonId(lesson.id);
                                  setSelectedReviewId(null);
                                  setSelectedMockExamId(null);
                                }}
                                className={`shrink-0 rounded-md border px-3 py-1.5 text-sm ${selectedReviewId === null && selectedMockExamId === null && selectedLesson?.id === lesson.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"} ${hasGaps && selectedLesson?.id !== lesson.id ? "border-rose-300" : ""}`}
                              >
                                Bài {lesson.displayOrder}
                                {lesson.id === selectedClass.suggestedLessonId && <span className="ml-1.5 text-emerald-500" aria-label="Bài đang học">●</span>}
                              </button>
                            );
                          })}
                        </div>
                        {selectedReviewItem ? (
                          <>
                            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                              <div>
                                <h3 className="font-medium">{selectedReviewItem.title}</h3>
                                {selectedReviewItem.subtitle && (
                                  <p className="text-xs text-muted-foreground">{selectedReviewItem.subtitle}</p>
                                )}
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {selectedClass.activityData.length} học viên · {selectedReviewItem.questionCount} câu
                              </span>
                            </div>
                            {selectedReviewItem.questionCount === 0 ? (
                              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                                Bài ôn tập này chưa có câu hỏi.
                              </p>
                            ) : (
                              <div className="overflow-x-auto rounded-lg border">
                                <table className="w-full min-w-[650px] text-left text-sm">
                                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                                    <tr>
                                      <th scope="col" className="min-w-44 px-3 py-3 font-medium">Học viên</th>
                                      <th scope="col" className="px-3 py-3 text-right font-medium">Tiến độ mới nhất</th>
                                      <th scope="col" className="px-3 py-3 text-right font-medium">Số lần làm</th>
                                      <th scope="col" className="px-3 py-3 text-right font-medium">Thời gian</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y">
                                    {sortedActivityData.map((student) => {
                                      const review = student.reviews.find((entry) => entry.id === selectedReviewItem.id);
                                      const latestAttemptAt = review?.lastAttemptAt;
                                      return (
                                        <tr key={student.student.id}>
                                          <th scope="row" className="px-3 py-2 text-left">
                                            <span className="block font-medium">{student.student.name ?? student.student.email}</span>
                                            <span className="block text-xs font-normal text-muted-foreground">
                                              {student.lastActivityAt
                                                ? `Hoạt động ${new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(student.lastActivityAt))}`
                                                : "Chưa có hoạt động"}
                                            </span>
                                          </th>
                                          <td className="px-3 py-2 text-right">
                                            {review?.hasAttempt ? (
                                              <button
                                                type="button"
                                                aria-haspopup="dialog"
                                                aria-label={`${review.percentage != null ? `${review.percentage}%` : review.status === "GRADED" ? "Đã chấm, chờ trả kết quả" : "Đang chờ chấm"} và bài làm ${selectedReviewItem.label} của ${student.student.name ?? student.student.email}`}
                                                onClick={() => openReviewProgress(selectedReviewItem, student.student)}
                                                title={review.percentage == null && review.status !== "GRADED" ? "Nhấn để chấm bài ôn tập" : undefined}
                                                className={`min-w-16 cursor-pointer rounded-md px-2.5 py-2 font-semibold tabular-nums transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${review.percentage == null ? "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200" : lessonProgressTone(review.percentage)}`}
                                              >
                                                {review.percentage != null
                                                  ? `${review.percentage}%`
                                                  : review.status === "GRADED" ? "Chờ trả" : "Chờ chấm"}
                                              </button>
                                            ) : (
                                              <span className="inline-flex min-w-16 justify-center rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground">
                                                Chưa làm
                                              </span>
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-right tabular-nums">{review?.attemptCount ?? 0}</td>
                                          <td className="px-3 py-2 text-right text-muted-foreground">
                                            {latestAttemptAt
                                              ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(latestAttemptAt))
                                              : "—"}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </>
                        ) : selectedMockExamItem ? (
                          <>
                            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                              <div>
                                <h3 className="font-medium">{selectedMockExamItem.title}</h3>
                                <p className="text-xs text-muted-foreground">Tiến độ và kết quả thi thử của học viên trong lớp.</p>
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {selectedClass.activityData.length} học viên · {selectedMockExamItem.questionCount} câu
                              </span>
                            </div>
                            <div className="overflow-x-auto rounded-lg border">
                              <table className="w-full min-w-[650px] text-left text-sm">
                                <thead className="bg-muted/50 text-xs text-muted-foreground">
                                  <tr>
                                    <th scope="col" className="min-w-44 px-3 py-3 font-medium">Học viên</th>
                                    <th scope="col" className="px-3 py-3 text-right font-medium">Kết quả mới nhất</th>
                                    <th scope="col" className="px-3 py-3 text-right font-medium">Số lần thi</th>
                                    <th scope="col" className="px-3 py-3 text-right font-medium">Thời gian</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y">
                                  {sortedActivityData.map((student) => {
                                    const exam = student.mockExams.find((entry) => entry.id === selectedMockExamItem.id);
                                    const latest = exam?.latest;
                                    const latestAt = latest?.submittedAt ?? latest?.startedAt ?? null;
                                    const resultLabel = latest?.percentage != null
                                      ? `${latest.percentage}%`
                                      : latest?.status === "IN_PROGRESS" ? "Đang làm" : "Đã nộp";
                                    const resultTone = latest?.status === "IN_PROGRESS"
                                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                                      : latest?.passed === true
                                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                                        : latest?.passed === false
                                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                                          : "bg-muted text-muted-foreground";
                                    return (
                                      <tr key={student.student.id}>
                                        <th scope="row" className="px-3 py-2 text-left">
                                          <span className="block font-medium">{student.student.name ?? student.student.email}</span>
                                          <span className="block text-xs font-normal text-muted-foreground">
                                            {student.lastActivityAt
                                              ? `Hoạt động ${new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(student.lastActivityAt))}`
                                              : "Chưa có hoạt động"}
                                          </span>
                                        </th>
                                        <td className="px-3 py-2 text-right">
                                          {latest ? (
                                            <button
                                              type="button"
                                              aria-haspopup="dialog"
                                              aria-label={`Xem ${resultLabel} và bài làm ${selectedMockExamItem.label} của ${student.student.name ?? student.student.email}`}
                                              onClick={() => openMockExamProgress(selectedMockExamItem, student.student)}
                                              className={`min-w-20 rounded-md px-2.5 py-2 font-semibold tabular-nums transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${resultTone}`}
                                            >
                                              {resultLabel}
                                            </button>
                                          ) : (
                                            <span className="inline-flex min-w-20 justify-center rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground">
                                              Chưa thi
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2 text-right tabular-nums">{exam?.attemptCount ?? 0}</td>
                                        <td className="px-3 py-2 text-right text-muted-foreground">
                                          {latestAt
                                            ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(latestAt))
                                            : "—"}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </>
                        ) : selectedLesson && (
                          <>
                            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                              <div>
                                <h3 className="font-medium">{selectedLesson.title}</h3>
                                <p className="text-xs text-muted-foreground">Bài được gợi ý dựa trên hoạt động gần nhất của lớp.</p>
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {selectedClass.activityData.length} học viên · {selectedLessonActivities.length} phần theo dõi
                              </span>
                            </div>
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Lọc học viên theo màu trạng thái">
                                {PROGRESS_STATUS_FILTERS.map((option) => (
                                  <button
                                    key={option.value}
                                    type="button"
                                    aria-pressed={progressStatusFilter === option.value}
                                    aria-label={`Lọc theo trạng thái ${option.label}: ${progressStatusFilterCounts[option.value]} học viên`}
                                    onClick={() => setProgressStatusFilter(option.value)}
                                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                                      progressStatusFilter === option.value
                                        ? "border-primary bg-primary text-primary-foreground"
                                        : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                                    }`}
                                  >
                                    {option.dotClassName && <span aria-hidden="true" className={`h-2 w-2 rounded-full ${option.dotClassName}`} />}
                                    {option.label} ({progressStatusFilterCounts[option.value]})
                                  </button>
                                ))}
                              </div>
                              <p className="text-xs text-muted-foreground" aria-live="polite">
                                Hiển thị {visibleLessonActivityData.length}/{sortedActivityData.length} học viên
                              </p>
                            </div>
                            <div className="overflow-x-auto rounded-lg border">
                              <table className="w-full min-w-[650px] text-left text-sm">
                                <thead className="bg-muted/50 text-xs text-muted-foreground">
                                  <tr>
                                    <th scope="col" className="min-w-44 px-3 py-3 font-medium">Học viên</th>
                                    {selectedLessonActivities.map((activity) => (
                                      <th scope="col" key={activity.tab} className="min-w-28 px-2 py-3 text-center font-medium">{activity.label}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y">
                                  {visibleLessonActivityData.map(({ student }) => {
                                    const lesson = student.lessons.find((item) => item.id === selectedLesson.id);
                                    return (
                                      <tr key={student.student.id}>
                                        <th scope="row" className="px-3 py-2 text-left">
                                          <button type="button" onClick={() => setSelectedStudentId(student.student.id)} className="font-medium hover:text-primary hover:underline">
                                            {student.student.name ?? student.student.email}
                                          </button>
                                          <span className="block text-xs font-normal text-muted-foreground">
                                            {student.lastActivityAt
                                              ? `Hoạt động ${new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(student.lastActivityAt))}`
                                              : "Chưa có hoạt động"}
                                          </span>
                                        </th>
                                        {selectedLessonActivities.map((activity) => {
                                          const result = lesson?.activities.find((item) => item.tab === activity.tab);
                                          const pending = activity.tab === "GRAMMAR" && result?.status === "waiting"
                                            ? selectedClass.pendingGrammarAttempts.find((attempt) => attempt.userId === student.student.id && attempt.lessonId === selectedLesson.id)
                                            : undefined;
                                          const pendingTranslationSubmissionId = activity.tab === "TRANSLATION"
                                            && result?.status === "waiting"
                                            ? result.translationSubmissionId
                                            : null;
                                          const pendingHskPracticeSubmissionId = activity.tab === "HSK_PRACTICE"
                                            && result?.status === "waiting"
                                            ? result.hskPracticeSubmissionId
                                            : null;
                                          const pendingWorkbookAttemptId = activity.tab === "WORKBOOK"
                                            && result?.status === "waiting"
                                            ? result.pendingWorkbookAttemptId
                                            : null;
                                          const displayedPercent = getDisplayedActivityPercent(result, activity.tab);
                                          const progressStatus = getActivityProgressStatus(result, activity.tab);
                                          const activityReviewData = (
                                            activity.tab === "PHONETICS"
                                            || activity.tab === "LISTENING"
                                            || activity.tab === "VOCABULARY_TEST"
                                            || activity.tab === "WORKBOOK"
                                            || activity.tab === "GRAMMAR"
                                          )
                                            && result != null
                                            && (activity.tab === "GRAMMAR"
                                              || result.status === "partial"
                                              || result.status === "completed")
                                            && result.correctCount != null
                                            && result.totalCount != null
                                            && result.totalCount > 0
                                            && (activity.tab === "GRAMMAR" || result.wrongAnswers.length > 0)
                                            ? {
                                                activityLabel: activity.label,
                                                studentName: student.student.name ?? student.student.email,
                                                lessonTitle: selectedLesson.title,
                                                correctCount: result.correctCount,
                                                totalCount: result.totalCount,
                                                wrongAnswers: result.wrongAnswers,
                                              }
                                            : null;
                                          const tileClassName = `inline-flex min-w-20 flex-col items-center rounded-md px-2 py-1.5 ${activityTone(progressStatus ?? result?.status ?? "missing", isSelectedLessonPast)}`;
                                          const tileContent = (
                                            <>
                                              <span className="font-semibold">
                                                {displayedPercent != null
                                                    ? `${displayedPercent}%`
                                                    : isSelectedLessonPast
                                                        ? "Bỏ sót"
                                                        : "Chưa làm"}
                                              </span>
                                              {result?.correctCount != null
                                                && result.totalCount != null
                                                && result.totalCount > 0
                                                && ((activity.tab !== "PHONETICS" && activity.tab !== "LISTENING") || result.status === "partial" || result.status === "completed") && (
                                                <span className={`text-[10px] ${activityReviewData ? "underline decoration-dotted underline-offset-2" : ""}`}>
                                                  {result.correctCount}/{result.totalCount}
                                                </span>
                                              )}
                                              <span className="text-[10px]">
                                                {displayedPercent != null
                                                  ? result?.status === "completed" || displayedPercent >= 80 ? "Đã làm" : "Đang làm"
                                                  : result?.status === "completed"
                                                    ? "Đã xong"
                                                    : result?.status === "partial"
                                                      ? "Đang làm"
                                                      : isSelectedLessonPast
                                                        ? "Cần hoàn thành"
                                                        : "Chưa bắt đầu"}
                                              </span>
                                            </>
                                          );
                                          return (
                                            <td key={activity.tab} className="px-2 py-2 text-center">
                                              {!result || result.status === "unavailable" ? (
                                                <span className="text-xs text-muted-foreground">Không áp dụng</span>
                                              ) : result.status === "waiting" && (pending || pendingTranslationSubmissionId || pendingHskPracticeSubmissionId || pendingWorkbookAttemptId) ? (
                                                <button
                                                  type="button"
                                                  aria-haspopup="dialog"
                                                  onClick={() => {
                                                    if (pendingTranslationSubmissionId) {
                                                      setSelectedTranslationSubmissionId(pendingTranslationSubmissionId);
                                                    } else if (pendingHskPracticeSubmissionId) {
                                                      setSelectedTranslationSubmissionId(pendingHskPracticeSubmissionId);
                                                    } else if (pending) {
                                                      startGradingQueue(
                                                        selectedClass.id,
                                                        selectedClass.courseId,
                                                        selectedClass.pendingGrammarAttempts,
                                                        pending,
                                                      );
                                                    } else if (pendingWorkbookAttemptId) {
                                                      openWorkbookGradingAttempt(
                                                        selectedClass.courseId,
                                                        selectedLesson.id,
                                                        student.student.id,
                                                        pendingWorkbookAttemptId,
                                                      );
                                                    }
                                                  }}
                                                  className="inline-flex rounded-md bg-blue-100 px-2.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-950"
                                                >
                                                  Chờ chấm <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
                                                </button>
                                              ) : (
                                                activityReviewData ? (
                                                  <button
                                                    type="button"
                                                    title={activityReviewData.wrongAnswers.length > 0
                                                      ? `Xem ${activityReviewData.wrongAnswers.length} câu chưa đúng`
                                                      : `Xem kết quả ${activityReviewData.activityLabel}`}
                                                    aria-haspopup="dialog"
                                                    aria-label={`Xem kết quả ${activityReviewData.activityLabel} của ${activityReviewData.studentName}: đúng ${activityReviewData.correctCount}/${activityReviewData.totalCount} câu`}
                                                    onClick={() => setSelectedActivityReview(activityReviewData)}
                                                    className={`${tileClassName} cursor-pointer transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                                                  >
                                                    {tileContent}
                                                  </button>
                                                ) : activity.tab === "TRANSLATION" && result.translationSubmissionId ? (
                                                  <button
                                                    type="button"
                                                    title="Xem bài luyện dịch"
                                                    aria-label={`Xem bài luyện dịch của ${student.student.name ?? student.student.email}`}
                                                    onClick={() => setSelectedTranslationSubmissionId(result.translationSubmissionId)}
                                                    className={`${tileClassName} cursor-pointer transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                                                  >
                                                    {tileContent}
                                                  </button>
                                                ) : activity.tab === "HSK_PRACTICE" && result.hskPracticeSubmissionId ? (
                                                  <button
                                                    type="button"
                                                    title="Xem bài luyện tập HSK"
                                                    aria-label={`Xem kết quả luyện tập HSK của ${student.student.name ?? student.student.email}`}
                                                    onClick={() => setSelectedTranslationSubmissionId(result.hskPracticeSubmissionId)}
                                                    className={`${tileClassName} cursor-pointer transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                                                  >
                                                    {tileContent}
                                                  </button>
                                                ) : (activity.tab === "LESSON" || activity.tab === "GRAMMAR") &&
                                                  (result.status === "partial" || result.status === "completed") ? (
                                                  <button
                                                    type="button"
                                                    title={`Xem chi tiết ${activity.label}`}
                                                    aria-label={`Xem chi tiết ${activity.label} của ${student.student.name ?? student.student.email}`}
                                                    onClick={() => {
                                                      if (activity.tab === "LESSON") {
                                                        const scriptMap = new Map<string, LessonReviewDialogState["scripts"][number]>();
                                                        for (const attempt of lesson?.lessonAttempts ?? []) {
                                                          const group = scriptMap.get(attempt.scriptId) ?? {
                                                            id: attempt.scriptId,
                                                            title: attempt.scriptTitle,
                                                            attempts: [],
                                                          };
                                                          group.attempts.push(attempt);
                                                          scriptMap.set(attempt.scriptId, group);
                                                        }
                                                        const scripts = [...scriptMap.values()].sort((first, second) =>
                                                          first.title.localeCompare(second.title, "vi", { numeric: true, sensitivity: "base" })
                                                        );
                                                        setSelectedLessonReview({
                                                          studentName: student.student.name ?? student.student.email,
                                                          lessonTitle: selectedLesson.title,
                                                          scripts,
                                                        });
                                                        setSelectedLessonScriptId(scripts[0]?.id ?? null);
                                                        return;
                                                      }
                                                    }}
                                                    className={`${tileClassName} cursor-pointer transition-shadow hover:ring-2 hover:ring-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                                                  >
                                                    {tileContent}
                                                  </button>
                                                ) : (
                                                  <span className={tileClassName}>
                                                    {tileContent}
                                                  </span>
                                                )
                                              )}
                                            </td>
                                          );
                                        })}
                                      </tr>
                                    );
                                  })}
                                  {visibleLessonActivityData.length === 0 && (
                                    <tr>
                                      <td colSpan={selectedLessonActivities.length + 1} role="status" className="px-3 py-8 text-center text-sm text-muted-foreground">
                                        Không có học viên thuộc trạng thái này.
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />Đã hoàn thành</span>
                              <span className="inline-flex items-center gap-1.5"><AlertCircle className="h-3.5 w-3.5 text-amber-600" />Đang làm</span>
                              <span className="inline-flex items-center gap-1.5"><ClipboardList className="h-3.5 w-3.5 text-blue-600" />Chờ chấm</span>
                              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-dashed border-rose-400" />Bỏ sót</span>
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-5 sm:pt-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 text-rose-600" />
                        <h2 className="font-semibold">Cần nhắc</h2>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <span className="text-sm text-muted-foreground">
                          {selectedLesson ? `${reminderRows.length}/${selectedClass.activityData.length} học viên còn phần chưa xong đến Bài ${selectedLesson.displayOrder}` : "Chưa có bài học"}
                        </span>
                        <Input
                          type="search"
                          aria-label="Tìm học viên cần nhắc"
                          placeholder="Tìm tên học viên..."
                          value={reminderSearch}
                          onChange={(event) => setReminderSearch(event.currentTarget.value)}
                          className="h-[34px] w-full sm:w-[210px]"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={reminderRows.length === 0}
                          onClick={() => {
                            setReminderLessonFilter("all");
                            setExpandedReminderStudentIds(new Set(reminderRows.map(({ student }) => student.student.id)));
                            setIsReminderDetailsOpen(true);
                          }}
                        >
                          Xem chi tiết
                        </Button>
                      </div>
                    </div>
                    {visibleDashboardReminderRows.length === 0 ? (
                      <p className="rounded-lg bg-emerald-50 px-3 py-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                        {reminderRows.length === 0
                          ? selectedClass.activityData.length === 0 ? "Lớp chưa có học viên." : "Không có phần học nào cần nhắc đến bài đang chọn."
                          : "Không tìm thấy học viên phù hợp."}
                      </p>
                    ) : (
                      <ul className="divide-y rounded-lg border">
                        {visibleDashboardReminderRows.map(({ student, missing }) => {
                          const missingByActivity = new Map<string, typeof missing>();
                          for (const item of missing) {
                            const activityItems = missingByActivity.get(item.activity) ?? [];
                            activityItems.push(item);
                            missingByActivity.set(item.activity, activityItems);
                          }

                          return (
                            <li key={student.student.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                              <div className="min-w-48 flex-1">
                                <button type="button" onClick={() => setSelectedStudentId(student.student.id)} className="text-left text-sm font-medium hover:text-primary hover:underline">
                                  {student.student.name ?? student.student.email}
                                </button>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {[...missingByActivity].map(([activity, items]) => {
                                    const tooltipId = `reminder-${student.student.id}-${activity.replace(/\W/g, "-")}`;
                                    return (
                                      <span
                                        key={activity}
                                        tabIndex={0}
                                        aria-describedby={tooltipId}
                                        className="group relative inline-flex cursor-help rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 outline-none hover:border-rose-300 hover:bg-rose-100 focus-visible:ring-2 focus-visible:ring-ring dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                                      >
                                        {activity}
                                        <span className="ml-1 rounded-full bg-background/80 px-1.5 tabular-nums">{items.length}</span>
                                        <span
                                          id={tooltipId}
                                          role="tooltip"
                                          className="invisible absolute bottom-full left-1/2 z-30 max-h-56 w-40 max-w-[calc(100vw-2rem)] -translate-x-1/2 overflow-y-auto whitespace-normal rounded-md border bg-popover p-2.5 text-left text-xs font-normal leading-relaxed text-popover-foreground opacity-0 shadow-lg transition-opacity after:absolute after:left-0 after:top-full after:h-2 after:w-full after:content-[''] group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100"
                                        >
                                          <span className="mb-1 block font-semibold">{activity} · {items.length} bài cần hoàn thành</span>
                                          {items.map((item) => (
                                            <span key={`${item.lessonOrder}-${item.lessonTitle}`} className="block">
                                              {item.isPast ? "Bỏ sót" : item.percent > 0 ? "Đang làm dở" : "Chưa hoàn thành"} · Bài {item.lessonOrder}: {item.lessonTitle}
                                            </span>
                                          ))}
                                        </span>
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                              <div className="flex shrink-0 flex-wrap gap-2">
                                {student.student.zaloUrl ? (
                                  <a
                                    href={student.student.zaloUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                                    aria-label={`Nhắn Zalo cho ${student.student.name ?? student.student.email}`}
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />Nhắn Zalo
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    title="Thêm số điện thoại Zalo trong Quản lý tài khoản để nhắn học viên"
                                    className="inline-flex cursor-not-allowed items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium text-muted-foreground opacity-60"
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />Nhắn Zalo
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </>
        ) : (
          <Card>
            <CardContent className="py-10 text-center">
              <p className="font-medium">Bạn chưa được phân công lớp học</p>
              <p className="mt-1 text-sm text-muted-foreground">Khi có lớp mới, thông tin tiến độ sẽ hiển thị tại đây.</p>
            </CardContent>
          </Card>
        )}

        {isReminderDetailsOpen && selectedClass && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsReminderDetailsOpen(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="reminder-details-title"
              className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl"
            >
              <header className="flex shrink-0 items-start justify-between gap-3 border-b p-4 sm:p-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    <h2 id="reminder-details-title" className="font-semibold">Học viên cần nhắc</h2>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {selectedClass.name}
                    {selectedLesson ? ` · Tiến độ đến Bài ${selectedLesson.displayOrder}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Đóng chi tiết nhắc nhở"
                  autoFocus
                  onClick={() => setIsReminderDetailsOpen(false)}
                  className="-mr-2 -mt-1 shrink-0"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </Button>
              </header>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-3 sm:grid-cols-3 sm:gap-4 sm:p-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Học viên cần nhắc</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums">
                      {reminderRows.length}/{selectedClass.activityData.length}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Nội dung còn thiếu</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-rose-600">{reminderMissingCount}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Tiến độ lớp</p>
                    <p className="mt-1 text-lg font-semibold">
                      {selectedLesson ? `Bài ${selectedLesson.displayOrder}` : "Chưa chọn bài"}
                    </p>
                  </div>
                </div>

                <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                  <SearchableDropdown
                    id="reminder-lesson-filter"
                    label="Lọc nội dung theo bài"
                    placeholder="Chọn bài"
                    searchPlaceholder="Tìm bài học..."
                    options={[
                      { value: "all", label: "Tất cả bài đã học" },
                      ...reminderLessonOptions.map((lesson) => ({
                        value: String(lesson.displayOrder),
                        label: `Bài ${lesson.displayOrder} · ${lesson.title}`,
                      })),
                    ]}
                    value={reminderLessonFilter}
                    onChange={setReminderLessonFilter}
                    className="min-w-0 flex-1"
                    triggerClassName="h-10 rounded-lg border-border bg-background text-sm transition-colors hover:border-primary/40 focus-visible:ring-primary/30"
                    contentClassName="min-w-0 rounded-xl border-border/80 p-1.5 shadow-lg"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 gap-2"
                    disabled={visibleReminderRows.length === 0}
                    onClick={() => {
                      setExpandedReminderStudentIds(
                        allVisibleReminderRowsExpanded
                          ? new Set()
                          : new Set(visibleReminderRows.map(({ student }) => student.student.id))
                      );
                    }}
                  >
                    {allVisibleReminderRowsExpanded
                      ? <ChevronUp aria-hidden="true" className="h-4 w-4" />
                      : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
                    {allVisibleReminderRowsExpanded ? "Thu gọn" : "Mở rộng"}
                  </Button>
                </div>

                {visibleReminderRows.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                    Không có nội dung cần nhắc trong bài đã chọn.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {visibleReminderRows.map(({ student, missing }) => {
                      const studentName = student.student.name ?? student.student.email;
                      const isExpanded = expandedReminderStudentIds.has(student.student.id);
                      const missingByLesson = new Map<number, typeof missing>();
                      for (const item of missing) {
                        const lessonItems = missingByLesson.get(item.lessonOrder) ?? [];
                        lessonItems.push(item);
                        missingByLesson.set(item.lessonOrder, lessonItems);
                      }

                      return (
                        <article key={student.student.id} className="overflow-hidden rounded-xl border bg-card">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => {
                              setExpandedReminderStudentIds((current) => {
                                const next = new Set(current);
                                if (next.has(student.student.id)) next.delete(student.student.id);
                                else next.add(student.student.id);
                                return next;
                              });
                            }}
                            className="flex w-full items-center justify-between gap-3 p-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:p-4"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold">{studentName}</span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                Chưa hoàn thành {missingByLesson.size} bài
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-rose-600">
                              {missing.length} mục thiếu
                              {isExpanded
                                ? <ChevronUp aria-hidden="true" className="h-4 w-4" />
                                : <ChevronDown aria-hidden="true" className="h-4 w-4" />}
                            </span>
                          </button>
                          {isExpanded && (
                            <div className="space-y-3 border-t px-3 py-3 sm:px-4">
                              {[...missingByLesson].map(([lessonOrder, lessonItems]) => (
                                <div key={lessonOrder} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                                  <p className="shrink-0 text-sm font-medium">
                                    Bài {lessonOrder}: {lessonItems[0].lessonTitle}
                                  </p>
                                  <div className="flex flex-wrap gap-1.5">
                                    {[...new Set(lessonItems.map(({ activity }) => activity))].map((activity) => (
                                      <span
                                        key={activity}
                                        className="rounded-md bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                                      >
                                        {activity}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ))}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="w-full gap-2"
                                onClick={() => void copyReminderMessage(studentName, missing)}
                              >
                                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                                Sao chép nội dung nhắc nhở
                              </Button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {pendingGrammarClass
          && (
            pendingGrammarClass.pendingGrammarAttempts.length > 0
            || pendingGrammarClass.pendingTranslationSubmissions.length > 0
              || pendingGrammarClass.pendingHskPracticeSubmissions.length > 0
            || pendingGrammarClass.pendingWorkbookAttempts.length > 0
          )
          && !gradingAttemptId
          && !gradingComplete && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="pending-grading-title"
              className="flex max-h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-xl border bg-background shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                    <h2 id="pending-grading-title" className="text-lg font-bold">Bài cần chấm</h2>
                    <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {pendingGrammarClass.name}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    {pendingGrammarClass.pendingGrammarAttempts.length
                      + pendingGrammarClass.pendingTranslationSubmissions.length
                      + pendingGrammarClass.pendingHskPracticeSubmissions.length
                      + pendingGrammarClass.pendingWorkbookAttempts.length} bài đang chờ chấm
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng danh sách bài chờ chấm"
                  onClick={() => {
                    setPendingGrammarClassId(null);
                    setGradingQueueIndex(null);
                  }}
                  className="shrink-0 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div
                role="tablist"
                aria-label="Loại bài cần chấm"
                className="flex shrink-0 gap-6 border-b bg-muted/30 px-5 sm:px-6"
              >
                {pendingGradingTabs.map((tab) => (
                  <button
                    key={tab.id}
                    id={`pending-grading-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={activePendingGradingTab === tab.id}
                    aria-controls="pending-grading-panel"
                    data-grading-tab={tab.id}
                    tabIndex={activePendingGradingTab === tab.id ? 0 : -1}
                    onClick={() => setPendingGradingTab(tab.id)}
                    onKeyDown={(event) => {
                      const currentIndex = pendingGradingTabs.findIndex((item) => item.id === tab.id);
                      let nextIndex: number | null = null;
                      if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % pendingGradingTabs.length;
                      if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + pendingGradingTabs.length) % pendingGradingTabs.length;
                      if (event.key === "Home") nextIndex = 0;
                      if (event.key === "End") nextIndex = pendingGradingTabs.length - 1;
                      if (nextIndex === null) return;
                      event.preventDefault();
                      const nextTab = pendingGradingTabs[nextIndex];
                      setPendingGradingTab(nextTab.id);
                      event.currentTarget.parentElement
                        ?.querySelector<HTMLButtonElement>(`[data-grading-tab="${nextTab.id}"]`)
                        ?.focus();
                    }}
                    className={`-mb-px inline-flex h-10 items-center gap-2 border-b-2 px-1 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      activePendingGradingTab === tab.id
                        ? "border-primary font-semibold text-primary"
                        : "border-transparent font-medium text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                    <span className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                      activePendingGradingTab === tab.id ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                    }`}>
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>
              <div
                id="pending-grading-panel"
                role="tabpanel"
                aria-labelledby={`pending-grading-tab-${activePendingGradingTab}`}
                className="custom-scrollbar min-h-0 flex-1 overflow-y-auto divide-y divide-border/70 px-5 py-2 sm:px-6"
              >
                {activePendingGradingTab === "grammar" ? (
                  pendingGrammarClass.pendingGrammarAttempts.length > 0 ? (
                  <ul className="divide-y">
                    {pendingGrammarClass.pendingGrammarAttempts.map((attempt) => (
                      <li key={attempt.id}>
                        <button
                          type="button"
                          onClick={() => {
                            startGradingQueue(
                              pendingGrammarClass.id,
                              pendingGrammarClass.courseId,
                              pendingGrammarClass.pendingGrammarAttempts,
                              attempt,
                            );
                          }}
                          className="group flex min-h-[68px] w-full items-center justify-between gap-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-foreground">
                              {attempt.lessonTitle} · {attempt.sectionTitle}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                              Học viên: <span className="font-medium text-foreground">{attempt.studentName}</span>
                            </span>
                          </span>
                          <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-primary px-3 text-xs font-semibold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                            Chấm bài <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  ) : (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Không còn bài ngữ pháp nào đang chờ chấm.
                    </p>
                  )
                ) : activePendingGradingTab === "translation" ? (
                  pendingGrammarClass.pendingTranslationSubmissions.length > 0 ? (
                  <ul className="divide-y">
                    {pendingGrammarClass.pendingTranslationSubmissions.map((submission) => (
                      <li key={submission.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingGrammarClassId(null);
                            setGradingQueueIndex(null);
                            setSelectedClassId(pendingGrammarClass.id);
                            setSelectedTranslationSubmissionId(submission.id);
                          }}
                          className="group flex min-h-[68px] w-full items-center justify-between gap-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-foreground">{submission.lesson.title}</span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                              Học viên: <span className="font-medium text-foreground">{submission.student.name ?? submission.student.email}</span>
                            </span>
                          </span>
                          <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-primary px-3 text-xs font-semibold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                            Chấm bài <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  ) : (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Không còn bài luyện dịch nào đang chờ chấm.
                    </p>
                  )
                ) : activePendingGradingTab === "hskPractice" ? (
                  pendingGrammarClass.pendingHskPracticeSubmissions.length > 0 ? (
                    <ul className="divide-y">
                      {pendingGrammarClass.pendingHskPracticeSubmissions.map((submission) => {
                        const firstAnswer = Array.isArray(submission.answers) ? submission.answers[0] : null;
                        const sectionTitle = isRecord(firstAnswer) && typeof firstAnswer.sectionTitle === "string"
                          ? firstAnswer.sectionTitle
                          : "Luyện tập HSK";
                        return (
                          <li key={submission.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingGrammarClassId(null);
                                setGradingQueueIndex(null);
                                setSelectedClassId(pendingGrammarClass.id);
                                setSelectedTranslationSubmissionId(submission.id);
                              }}
                              className="group flex min-h-[68px] w-full items-center justify-between gap-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13px] font-semibold text-foreground">
                                  {submission.lesson.title} · {sectionTitle}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                                  Học viên: <span className="font-medium text-foreground">{submission.student.name ?? submission.student.email}</span>
                                </span>
                              </span>
                              <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-primary px-3 text-xs font-semibold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                                Chấm bài <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Không còn phần luyện tập HSK nào đang chờ chấm.
                    </p>
                  )
                ) : (
                  pendingGrammarClass.pendingWorkbookAttempts.length > 0 ? (
                  <ul className="divide-y">
                    {pendingGrammarClass.pendingWorkbookAttempts.map((attempt) => (
                      <li key={attempt.id}>
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          onClick={() => openWorkbookGradingAttempt(
                            pendingGrammarClass.courseId,
                            attempt.lessonId,
                            attempt.userId,
                            attempt.id,
                          )}
                          className="group flex min-h-[68px] w-full items-center justify-between gap-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-foreground">
                              {attempt.lessonTitle} · {attempt.blockTitle}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                              Học viên: <span className="font-medium text-foreground">{attempt.studentName}</span>
                            </span>
                          </span>
                          <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-primary px-3 text-xs font-semibold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                            Chấm bài <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  ) : (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Không còn bài Sách bài tập nào đang chờ chấm.
                    </p>
                  )
                )}
              </div>
              <footer className="flex flex-col gap-3 border-t bg-muted/30 px-5 py-3.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <span>Chọn một bài để mở giao diện chấm nhanh</span>
                {activePendingGradingTab === "grammar" && pendingGrammarClass.pendingGrammarAttempts[0] && (
                  <button
                    type="button"
                    onClick={() => startGradingQueue(
                      pendingGrammarClass.id,
                      pendingGrammarClass.courseId,
                      pendingGrammarClass.pendingGrammarAttempts,
                      pendingGrammarClass.pendingGrammarAttempts[0],
                    )}
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Bắt đầu chấm từ bài 1
                  </button>
                )}
              </footer>
            </section>
          </div>
        )}

        {pendingAssessmentDialog && pendingAssessmentDialogClass && pendingAssessmentDialogItem && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setPendingAssessmentDialog(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="pending-assessment-title"
              className="flex max-h-[88vh] w-full max-w-[680px] flex-col overflow-hidden rounded-xl border bg-background shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-primary" />
                    <h2 id="pending-assessment-title" className="text-lg font-bold">
                      {pendingAssessmentDialogItem.title}
                    </h2>
                    <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {pendingAssessmentDialogClass.name}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    {pendingAssessmentDialogItem.count} lượt làm đang chờ chấm
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng danh sách đề kiểm tra chờ chấm"
                  onClick={() => setPendingAssessmentDialog(null)}
                  className="shrink-0 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ul className="custom-scrollbar min-h-0 flex-1 divide-y divide-border/70 overflow-y-auto px-5 py-2 sm:px-6">
                {pendingAssessmentDialogItem.attempts.map((attempt) => (
                  <li key={attempt.attemptId}>
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => {
                        openAssessmentGradingAttempt(
                          pendingAssessmentDialogClass.id,
                          pendingAssessmentDialogClass.courseId,
                          pendingAssessmentDialogItem.assessmentId,
                          attempt.userId,
                          attempt.attemptId,
                        );
                      }}
                      className="group flex min-h-[68px] w-full items-center justify-between gap-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-foreground">
                          {attempt.studentName}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                          Lượt {attempt.attemptNumber} · Chờ giáo viên chấm
                          {attempt.submittedAt
                            ? ` · Nộp ${new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(attempt.submittedAt))}`
                            : ""}
                        </span>
                      </span>
                      <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-primary px-3 text-xs font-semibold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                        Chấm bài <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <footer className="border-t bg-muted/30 px-5 py-3.5 text-xs text-muted-foreground sm:px-6">
                Chọn học viên để mở lượt làm cần chấm.
              </footer>
            </section>
          </div>
        )}

        {assessmentGradingAttempt && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget && assessmentGradeSubmitFetcher.state === "idle") {
                setAssessmentGradingAttempt(null);
              }
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="assessment-grading-title"
              className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl"
            >
              <div className="flex items-start justify-between gap-3 border-b p-4 sm:p-5">
                <div className="min-w-0">
                  <h2 id="assessment-grading-title" className="text-lg font-semibold">Chấm đề kiểm tra</h2>
                  <p className="mt-1 truncate text-sm text-muted-foreground">
                    {assessmentGradingStudent?.name ?? assessmentGradingStudent?.email ?? "Đang tải học viên"}
                    {assessmentGradingData?.item.title
                      ? ` · ${assessmentGradingData.item.title}`
                      : pendingAssessmentDialogItem ? ` · ${pendingAssessmentDialogItem.title}` : ""}
                    {assessmentGradingAttemptData ? ` · Lượt ${assessmentGradingAttemptData.attemptNumber}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng cửa sổ chấm đề kiểm tra"
                  disabled={assessmentGradeSubmitFetcher.state !== "idle"}
                  onClick={() => setAssessmentGradingAttempt(null)}
                  className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {assessmentGradingFetcher.state === "loading" ? (
                <div className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground" role="status">
                  <Loader2 className="h-4 w-4 animate-spin" />Đang tải bài làm...
                </div>
              ) : !assessmentGradingData || !assessmentGradingStudent || !assessmentGradingAttemptData ? (
                <div className="p-8 text-center">
                  <p role="alert" className="text-sm text-destructive">
                    Không tải được bài làm. Hãy thử tải lại.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-3"
                    onClick={() => openAssessmentGradingAttempt(
                      assessmentGradingAttempt.classId,
                      assessmentGradingAttempt.courseId,
                      assessmentGradingAttempt.assessmentId,
                      assessmentGradingAttempt.studentId,
                      assessmentGradingAttempt.attemptId,
                    )}
                  >
                    Thử tải lại
                  </Button>
                </div>
              ) : (
                <assessmentGradeSubmitFetcher.Form
                  method="post"
                  action={`/teacher/courses/${encodeURIComponent(assessmentGradingAttempt.courseId)}/progress/assessments/${encodeURIComponent(assessmentGradingAttempt.assessmentId)}`}
                  onSubmit={() => setAssessmentGradeSubmissionAttemptId(assessmentGradingAttempt.attemptId)}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <input type="hidden" name="intent" value="grade-course-assessment" />
                  <input type="hidden" name="classId" value={assessmentGradingAttempt.classId} />
                  <input type="hidden" name="attemptId" value={assessmentGradingAttempt.attemptId} />
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                    <p className="text-sm text-muted-foreground">
                      Chấm điểm và thêm nhận xét cho từng câu trả lời.
                    </p>
                    {assessmentGradeSubmissionAttemptId === assessmentGradingAttempt.attemptId
                      && assessmentGradeSubmitFetcher.data
                      && "error" in assessmentGradeSubmitFetcher.data
                      && assessmentGradeSubmitFetcher.data.error && (
                        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                          {assessmentGradeSubmitFetcher.data.error}
                        </p>
                      )}
                    {assessmentGradingAttemptData.questions.length === 0 ? (
                      <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                        Không tìm thấy câu trả lời cần chấm. Hãy tải lại lượt làm.
                      </p>
                    ) : (
                      assessmentGradingAttemptData.questions.map((question) => (
                        <article key={question.id} className="space-y-2 rounded-lg border p-3 sm:p-4">
                          <div className="space-y-1">
                            <p className="text-xs font-medium text-muted-foreground">
                              {question.sectionTitle} · Câu {question.number} · Tối đa {question.points} điểm
                            </p>
                            {question.prompt && <p className="whitespace-pre-wrap text-sm font-medium">{question.prompt}</p>}
                            <p className="whitespace-pre-wrap break-words text-sm">
                              <span className="text-muted-foreground">Học viên trả lời: </span>
                              {question.answer || <span className="italic text-muted-foreground">Bỏ trống</span>}
                            </p>
                            {question.rubric && (
                              <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                                <span className="font-medium text-foreground">Tiêu chí chấm: </span>{question.rubric}
                              </p>
                            )}
                          </div>
                          <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                            <label
                              htmlFor={`assessment-score-${assessmentGradingAttempt.attemptId}-${question.id}`}
                              className="text-sm font-medium"
                            >
                              Điểm (0–{question.points})
                              <input
                                id={`assessment-score-${assessmentGradingAttempt.attemptId}-${question.id}`}
                                name={`score-${question.id}`}
                                type="number"
                                min="0"
                                max={question.points}
                                step="0.01"
                                required
                                defaultValue={question.score ?? ""}
                                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              />
                            </label>
                            <label
                              htmlFor={`assessment-feedback-${assessmentGradingAttempt.attemptId}-${question.id}`}
                              className="text-sm font-medium"
                            >
                              Nhận xét (không bắt buộc)
                              <textarea
                                id={`assessment-feedback-${assessmentGradingAttempt.attemptId}-${question.id}`}
                                name={`feedback-${question.id}`}
                                defaultValue={question.feedback}
                                maxLength={2000}
                                rows={2}
                                className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              />
                            </label>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                  <footer className="flex justify-end gap-2 border-t p-4 sm:px-5">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={assessmentGradeSubmitFetcher.state !== "idle"}
                      onClick={() => setAssessmentGradingAttempt(null)}
                    >
                      Để sau
                    </Button>
                    <Button
                      type="submit"
                      disabled={
                        assessmentGradeSubmitFetcher.state !== "idle"
                        || assessmentGradingAttemptData.questions.length === 0
                      }
                    >
                      {assessmentGradeSubmitFetcher.state !== "idle" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      {assessmentGradeSubmitFetcher.state !== "idle" ? "Đang lưu..." : "Lưu điểm và hoàn tất chấm"}
                    </Button>
                  </footer>
                </assessmentGradeSubmitFetcher.Form>
              )}
            </section>
          </div>
        )}

        {selectedStudent && selectedClass && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex justify-end bg-black/45"
            role="presentation"
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="student-progress-title"
              className="h-full w-full max-w-xl overflow-y-auto border-l bg-background p-5 shadow-xl sm:p-6"
            >
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <h2 id="student-progress-title" className="text-lg font-semibold">{selectedStudent.student.name ?? selectedStudent.student.email}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{selectedClass.name} · {selectedClass.course.title}</p>
                </div>
                <button type="button" aria-label="Đóng tiến độ học viên" onClick={() => setSelectedStudentId(null)} className="rounded-md p-2 text-muted-foreground hover:bg-muted">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[400px] text-left text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Bài học</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Hoàn thành</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {selectedStudent.lessons.map((lesson) => {
                      const progress = getLessonProgress(lesson.activities);
                      return (
                        <tr key={lesson.id}>
                          <th scope="row" className="px-3 py-2 font-medium">{lesson.title}</th>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {progress.total > 0 ? `${progress.percent}% · ${progress.completed}/${progress.total}` : "Không áp dụng"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Link
                to={`/teacher/courses/${selectedClass.courseId}/students/${selectedStudent.student.id}`}
                className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                Mở hồ sơ tiến độ đầy đủ <ArrowUpRight className="h-4 w-4" />
              </Link>
            </section>
          </div>
        )}

        {selectedLessonReview && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-6"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setSelectedLessonReview(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="lesson-review-title"
              className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg border bg-background shadow-xl"
            >
              <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b bg-background px-4 py-4 sm:px-5">
                <div>
                  <h2 id="lesson-review-title" className="text-base font-semibold">Lịch sử Bài khóa</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {selectedLessonReview.studentName} · {selectedLessonReview.lessonTitle}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng lịch sử Bài khóa"
                  onClick={() => setSelectedLessonReview(null)}
                  className="rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="divide-y px-4 sm:px-5">
                {selectedLessonReview.scripts.length > 0 ? (
                  <>
                    <div className="sticky top-[73px] z-[9] -mx-4 overflow-x-auto border-b bg-background px-4 sm:-mx-5 sm:px-5" role="tablist" aria-label="Các bài khóa">
                      <div className="flex min-w-max gap-1">
                        {selectedLessonReview.scripts.map((script, scriptIndex) => {
                          const selected = script.id === (selectedLessonScriptId ?? selectedLessonReview.scripts[0]?.id);
                          return (
                            <button
                              key={script.id}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              onClick={() => setSelectedLessonScriptId(script.id)}
                              className={`border-b-2 px-4 py-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                                selected
                                  ? "border-primary font-semibold text-primary"
                                  : "border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground"
                              }`}
                            >
                              {script.title || `Bài khóa ${scriptIndex + 1}`}
                              <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums">
                                {script.attempts.length}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {selectedLessonReview.scripts
                      .filter((script) => script.id === (selectedLessonScriptId ?? selectedLessonReview.scripts[0]?.id))
                      .map((script) => (
                        <section key={script.id} className="py-5 first:pt-4" role="tabpanel">
                          <div className="mb-3 flex items-center justify-between gap-3">
                            <h3 className="font-semibold">{script.title}</h3>
                            <span className="text-xs text-muted-foreground tabular-nums">{script.attempts.length} lượt làm</span>
                          </div>
                          <div className="divide-y border-t">
                            {script.attempts.map((attempt, index) => {
                              const pinyinComparison = attempt.transcript
                                ? comparePronunciationPinyin(
                                    attempt.scriptText,
                                    attempt.transcript,
                                    attempt.scriptPinyin || undefined,
                                  )
                                : [];

                              return (
                              <article key={attempt.id} className="py-5 first:pt-3">
                                <div className="mb-3 flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                        {script.attempts.length - index}
                                      </span>
                                      <p className="font-semibold">Lượt {script.attempts.length - index}</p>
                                    </div>
                                    <p className="mt-1.5 pl-9 text-xs text-muted-foreground">
                                      {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(attempt.completedAt))}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-2">
                                    {attempt.evaluation && (
                                      <span className="hidden rounded-md border bg-background px-2 py-1 text-xs font-medium sm:inline-flex">
                                        {attempt.evaluation}
                                      </span>
                                    )}
                                    <span
                                      className={`rounded-md px-2.5 py-1.5 text-sm font-bold tabular-nums ${
                                        attempt.score == null
                                          ? "bg-muted text-muted-foreground"
                                          : attempt.score >= 80
                                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                            : attempt.score >= 50
                                              ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                              : "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                                      }`}
                                    >
                                      {attempt.score != null ? `${Math.round(attempt.score)} / 100` : "— / 100"}
                                    </span>
                                  </div>
                                </div>
                                <div className="grid overflow-hidden rounded-lg border md:grid-cols-2">
                                  <div className="border-b p-3 md:border-b-0 md:border-r">
                                    <p className="text-xs font-medium text-muted-foreground">Chuẩn</p>
                                    <p className="mt-2 break-words text-base leading-7">
                                      {attempt.transcript
                                        ? pinyinComparison.map((item, comparisonIndex) => item.scriptPinyin && (
                                            <span
                                              key={`script-pinyin-${comparisonIndex}`}
                                              className={item.status === "incorrect" || item.status === "missing"
                                                ? "rounded-sm bg-destructive/10 px-0.5 font-semibold text-destructive"
                                                : undefined}
                                            >
                                              {toPinyinText(item.scriptPinyin)}{" "}
                                            </span>
                                          ))
                                        : attempt.scriptPinyin || toPinyinText(attempt.scriptText) || "—"}
                                    </p>
                                  </div>
                                  <div className="bg-muted/20 p-3">
                                    <p className="text-xs font-medium text-muted-foreground">Học viên đọc</p>
                                    <p className="mt-2 break-words text-base leading-7">
                                      {attempt.transcript
                                        ? pinyinComparison.map((item, comparisonIndex) => item.spokenPinyin && (
                                            <span
                                              key={`spoken-pinyin-${comparisonIndex}`}
                                              className={item.status === "incorrect" || item.status === "extra"
                                                ? "rounded-sm bg-destructive/10 px-0.5 font-semibold text-destructive"
                                                : undefined}
                                            >
                                              {toPinyinText(item.spokenPinyin)}{" "}
                                            </span>
                                          ))
                                        : "Chưa có nội dung nhận diện."}
                                    </p>
                                  </div>
                                </div>
                                {attempt.transcript && (
                                  <p className="mt-2 text-xs text-muted-foreground">
                                    Âm tiết đỏ là phần khác, thiếu hoặc đọc thừa. So khớp chưa đánh giá thanh điệu; hãy nghe lại bản ghi để xác nhận.
                                  </p>
                                )}
                              </article>
                              );
                            })}
                          </div>
                        </section>
                      ))}
                  </>
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Học viên chưa có dữ liệu chi tiết lượt làm Bài khóa.
                  </p>
                )}
              </div>
            </section>
          </div>
        )}

        {selectedActivityReview && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-6"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setSelectedActivityReview(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="activity-review-title"
              className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border bg-background p-5 shadow-xl"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 id="activity-review-title" className="text-base font-semibold">
                    {selectedActivityReview.activityLabel}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {selectedActivityReview.studentName} · {selectedActivityReview.lessonTitle}
                  </p>
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-sm font-medium tabular-nums">
                    <span className="text-foreground">{selectedActivityReview.correctCount}/{selectedActivityReview.totalCount} câu đúng</span>
                    <span className="text-muted-foreground">· {selectedActivityReview.wrongAnswers.length} câu cần xem lại</span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Đóng câu sai ${selectedActivityReview.activityLabel}`}
                  onClick={() => setSelectedActivityReview(null)}
                  className="rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {selectedActivityReview.wrongAnswers.length > 0 ? (
                <ol className="divide-y rounded-md border">
                  {selectedActivityReview.wrongAnswers.map((answer, index) => (
                    <li key={`${answer.groupLabel}-${answer.prompt}-${index}`} className="space-y-3 px-3 py-4 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">{answer.prompt}</p>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          answer.given
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                            : "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
                        }`}>
                          {answer.given ? "Trả lời chưa đúng" : "Chưa trả lời"}
                        </span>
                      </div>
                      {answer.groupLabel !== selectedActivityReview.activityLabel && (
                        <p className="text-xs text-muted-foreground">
                          {selectedActivityReview.activityLabel === "Ngữ âm"
                            ? `Phần: ${answer.groupLabel}`
                            : answer.groupLabel}
                        </p>
                      )}
                      {answer.full && (
                        <div>
                          <p className="mb-1 text-xs font-medium text-muted-foreground">
                            {selectedActivityReview.activityLabel === "Nghe câu"
                              ? "Câu nghe"
                              : selectedActivityReview.activityLabel === "Ôn từ vựng"
                                ? "Từ vựng"
                                : selectedActivityReview.activityLabel === "Ngữ âm"
                                  ? "Nội dung câu"
                                  : "Nội dung"}
                          </p>
                          <p className={`content-text text-base font-medium ${answer.answerMode === "pinyin" ? "pinyin-text" : answer.answerMode === "chinese" ? "hanzi-display" : ""}`}>
                            {answer.full}
                          </p>
                        </div>
                      )}
                      {answer.translation && (
                        <p className="text-xs text-muted-foreground">Nghĩa: {answer.translation}</p>
                      )}
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="min-w-0 rounded-md border border-rose-200 bg-rose-50/70 px-3 py-2.5 dark:border-rose-900 dark:bg-rose-950/25">
                          <p className="text-xs font-medium text-rose-800 dark:text-rose-200">Học viên trả lời</p>
                          <p className={`mt-1 break-words font-medium text-rose-950 dark:text-rose-100 ${answer.answerMode === "pinyin" ? "pinyin-text" : answer.answerMode === "chinese" ? "hanzi-display" : ""}`}>
                            {answer.given || "Chưa trả lời"}
                          </p>
                        </div>
                        <div className="min-w-0 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 dark:border-emerald-900 dark:bg-emerald-950/25">
                          <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">Đáp án đúng</p>
                          <p className={`mt-1 break-words font-medium text-emerald-950 dark:text-emerald-100 ${answer.answerMode === "pinyin" ? "pinyin-text" : answer.answerMode === "chinese" ? "hanzi-display" : ""}`}>
                            {answer.correctAnswer || "—"}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : selectedActivityReview.correctCount === selectedActivityReview.totalCount ? (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  Học viên làm đúng tất cả câu trong phần này.
                </p>
              ) : (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  Lượt làm này chưa lưu dữ liệu chi tiết từng câu.
                </p>
              )}
              {selectedActivityReview.wrongAnswers.length
                < selectedActivityReview.totalCount - selectedActivityReview.correctCount && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Có câu chưa làm hoặc không lưu chi tiết đáp án trong dữ liệu lượt nộp.
                </p>
              )}
            </section>
          </div>
        )}

        {selectedReviewProgress && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget && reviewGradingFetcher.state === "idle") {
                closeReviewProgress();
              }
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="review-progress-title"
              className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl"
            >
              <header className="flex shrink-0 items-start justify-between gap-3 border-b p-4 sm:p-5">
                <div className="min-w-0">
                  <h2 id="review-progress-title" className="text-lg font-semibold">Chấm bài ôn tập</h2>
                  <p className="mt-1 break-words text-sm font-medium text-primary">
                    {selectedReviewProgress.reviewTitle} · {selectedReviewProgressData?.selectedClass?.name ?? "Tiến độ ôn tập"}
                  </p>
                  <p className="mt-1 break-words text-sm text-muted-foreground">
                    {selectedReviewProgress.studentName}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng tiến độ ôn tập"
                  disabled={reviewGradingFetcher.state !== "idle"}
                  onClick={closeReviewProgress}
                  className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                {reviewGradingFetcher.data?.error && (
                  <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    {reviewGradingFetcher.data.error}
                  </p>
                )}
                {reviewProgressFetcher.state !== "idle" ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground" role="status">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang tải bài làm…
                  </div>
                ) : !selectedReviewProgressData ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Chưa tải được dữ liệu ôn tập. Hãy đóng hộp thoại và thử lại.
                  </p>
                ) : !selectedReviewAttempts || selectedReviewAttempts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    Học viên chưa có lượt làm bài ôn tập này.
                  </p>
                ) : (
                  <ol className="space-y-6">
                    {selectedReviewAttempts.map((attempt, index) => {
                      const attemptGrades = attempt.answers.map((answer) => ({
                        answer,
                        correct: reviewGradeOverrides[`${attempt.id}:${answer.questionId}`] ?? answer.correct ?? answer.suggestedCorrect,
                      }));
                      const gradedCount = attemptGrades.filter(({ correct }) => correct !== null).length;
                      const correctCount = attemptGrades.filter(({ correct }) => correct === true).length;
                      const expectedPercentage = attemptGrades.length > 0 && gradedCount === attemptGrades.length
                        ? Math.round((correctCount / attemptGrades.length) * 100)
                        : null;

                      return (
                        <li key={attempt.id} className="space-y-3">
                          <reviewGradingFetcher.Form
                            method="post"
                            action={`/teacher/courses/${selectedReviewProgressData.course.id}/progress/reviews/${selectedReviewProgress.reviewId}?classId=${encodeURIComponent(selectedReviewProgress.classId)}`}
                          >
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <h3 className="font-semibold">Lượt làm {selectedReviewAttempts.length - index}</h3>
                                <time className="text-xs text-muted-foreground" dateTime={attempt.date}>
                                  {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(attempt.date))}
                                </time>
                              </div>
                              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                                attempt.status === "RETURNED"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                                  : attempt.status === "GRADED"
                                    ? "bg-blue-100 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200"
                                    : "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
                              }`}>
                                {attempt.status === "RETURNED"
                                  ? `${attempt.correctCount}/${attempt.totalQuestions} câu · ${attempt.percentage}%`
                                  : attempt.status === "GRADED" ? "Đã chấm · chờ trả" : "Chờ chấm"}
                              </span>
                            </div>
                            {attempt.status !== "RETURNED" && (
                              <>
                                <input type="hidden" name="classId" value={selectedReviewProgress.classId} />
                                <input type="hidden" name="attemptId" value={attempt.id} />
                              </>
                            )}
                            <div className="space-y-3">
                              {attemptGrades.map(({ answer, correct }, answerIndex) => (
                                <article key={`${attempt.id}-${answerIndex}`} className="space-y-3 rounded-lg border p-3 sm:p-4">
                                  <div className="flex flex-wrap items-start gap-2">
                                    <span className="mt-0.5 font-mono text-xs text-muted-foreground">{answerIndex + 1}.</span>
                                    <div className="min-w-0 flex-1 space-y-2">
                                      <p className="whitespace-pre-wrap text-sm font-medium">{answer.prompt}</p>
                                      <p className="whitespace-pre-wrap text-sm">
                                        <span className="text-muted-foreground">Học viên trả lời: </span>
                                        {answer.answer || <em className="text-muted-foreground">bỏ trống</em>}
                                      </p>
                                      <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                                        <span className="font-medium text-foreground">Đáp án chuẩn: </span>{answer.correctAnswer}
                                      </p>
                                    </div>
                                  </div>
                                  {attempt.status === "RETURNED" ? (
                                    <div className="space-y-2 border-t pt-3">
                                      <p className="text-xs font-medium text-muted-foreground">
                                        Kết quả: <span className="text-foreground">{correct ? "Đúng" : "Chưa đúng"}</span>
                                      </p>
                                      {answer.feedback && (
                                        <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                                          <span className="font-medium text-foreground">Nhận xét: </span>{answer.feedback}
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="space-y-2 border-t pt-3">
                                      <input
                                        type="hidden"
                                        name={`grade-${answer.questionId}`}
                                        value={correct === null ? "" : correct ? "correct" : "incorrect"}
                                      />
                                      <div className="flex gap-2" role="group" aria-label={`Chấm câu ${answerIndex + 1}`}>
                                        <Button
                                          type="button"
                                          size="sm"
                                          aria-pressed={correct}
                                          variant={correct === true ? "default" : "outline"}
                                          className={correct === true ? "bg-success text-success-foreground hover:bg-success/90" : ""}
                                          onClick={() => {
                                            setReviewGradeOverrides((current) => ({
                                              ...current,
                                              [`${attempt.id}:${answer.questionId}`]: true,
                                            }));
                                            markReviewAttemptDirty(attempt.id);
                                          }}
                                        >
                                          <CheckCircle2 className="mr-1.5 h-4 w-4" />Đúng
                                        </Button>
                                        <Button
                                          type="button"
                                          size="sm"
                                          aria-pressed={correct === false}
                                          variant={correct === false ? "destructive" : "outline"}
                                          onClick={() => {
                                            setReviewGradeOverrides((current) => ({
                                              ...current,
                                              [`${attempt.id}:${answer.questionId}`]: false,
                                            }));
                                            markReviewAttemptDirty(attempt.id);
                                          }}
                                        >
                                          <XCircle className="mr-1.5 h-4 w-4" />Sai
                                        </Button>
                                      </div>
                                      <span className="text-xs text-muted-foreground">
                                        Tự chấm: <strong className="text-foreground">{answer.suggestedCorrect ? "Đúng" : "Sai"}</strong>
                                      </span>
                                      <label
                                        htmlFor={`review-teacher-feedback-${attempt.id}-${answer.questionId}`}
                                        className="text-xs font-medium"
                                      >
                                        Đáp án/Nhận xét <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
                                      </label>
                                      <Textarea
                                        id={`review-teacher-feedback-${attempt.id}-${answer.questionId}`}
                                        name={`feedback-${answer.questionId}`}
                                        defaultValue={answer.feedback}
                                        maxLength={2000}
                                        rows={2}
                                        onChange={() => markReviewAttemptDirty(attempt.id)}
                                        placeholder="Nhập nhận xét hoặc đáp án thay thế"
                                      />
                                    </div>
                                  )}
                                </article>
                              ))}
                              {attempt.answers.length === 0 && (
                                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                                  Bài làm không có dữ liệu câu trả lời để chấm.
                                </p>
                              )}
                            </div>
                            {attempt.status !== "RETURNED" && (
                              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t p-4 sm:px-5">
                                <p className="text-sm text-muted-foreground">
                                  Điểm dự kiến: {expectedPercentage === null
                                    ? `${gradedCount}/${attemptGrades.length} câu đã chấm`
                                    : `${expectedPercentage}%`}
                                </p>
                                <Button
                                  type="submit"
                                  name="intent"
                                  value="return-review-grades"
                                  disabled={reviewGradingFetcher.state !== "idle" || gradedCount !== attemptGrades.length || attemptGrades.length === 0}
                                >
                                  {reviewGradingFetcher.state !== "idle" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                  {reviewGradingFetcher.state !== "idle" ? "Đang lưu..." : "Trả kết quả"}
                                </Button>
                              </div>
                            )}
                          </reviewGradingFetcher.Form>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </section>
          </div>
        )}

        {selectedMockExamProgress && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-6"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setSelectedMockExamProgress(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="mock-exam-progress-title"
              className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl"
            >
              <div className="flex items-start justify-between gap-3 border-b px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <h2 id="mock-exam-progress-title" className="break-words font-semibold leading-tight">{selectedMockExamProgress.mockExamTitle}</h2>
                  <p className="mt-0.5 break-words text-sm text-muted-foreground">
                    {selectedMockExamProgress.studentName} · {selectedClass?.name ?? "Tiến độ thi thử"}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng tiến độ thi thử"
                  onClick={() => setSelectedMockExamProgress(null)}
                  className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="min-h-0 overflow-y-auto p-3 sm:p-4">
                {selectedMockExamAttempts.length > 1 && (
                  <div className="mb-4">
                    <h3 className="mb-2 text-sm font-medium">Lịch sử các lần thi</h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedMockExamAttempts.map((attempt) => (
                        <button
                          key={attempt.id}
                          type="button"
                          aria-pressed={selectedMockExamProgress.attemptId === attempt.id}
                          onClick={() => openMockExamAttempt(attempt.id)}
                          className={`rounded-md border px-2.5 py-1.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedMockExamProgress.attemptId === attempt.id ? "border-primary bg-primary/10" : "hover:bg-muted"}`}
                        >
                          <span className="block font-medium">Lượt {attempt.attemptNumber}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {attempt.percentage != null
                              ? `${attempt.percentage}%`
                              : attempt.status === "IN_PROGRESS" ? "Đang làm" : "Đã nộp"}
                            {" · "}
                            {new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" })
                              .format(new Date(attempt.submittedAt ?? attempt.startedAt))}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {mockExamAttemptFetcher.state !== "idle" ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground" role="status">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang tải bài thi…
                  </div>
                ) : !selectedMockExamAttemptData ? (
                  <div className="py-6 text-center">
                    <p className="text-sm text-muted-foreground">Chưa tải được bài thi. Hãy thử tải lại.</p>
                    <button
                      type="button"
                      onClick={() => openMockExamAttempt(selectedMockExamProgress.attemptId)}
                      className="mt-3 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Thử lại
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                      <div>
                        <h3 className="font-medium">Lượt thi {selectedMockExamAttemptData.attempt.attemptNumber}</h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {selectedMockExamAttemptData.attempt.answeredCount}/{selectedMockExamAttemptData.attempt.questionCount} câu đã trả lời
                          {" · Bắt đầu "}
                          {new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" })
                            .format(new Date(selectedMockExamAttemptData.attempt.startedAt))}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className={`font-semibold ${selectedMockExamAttemptData.attempt.status === "IN_PROGRESS" ? "text-amber-700 dark:text-amber-300" : selectedMockExamAttemptData.attempt.passed ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                          {selectedMockExamAttemptData.attempt.status === "IN_PROGRESS"
                            ? "Đang làm"
                            : selectedMockExamAttemptData.attempt.passed ? "Đạt" : "Chưa đạt"}
                        </p>
                        {selectedMockExamAttemptData.attempt.percentage != null && (
                          <p className="mt-0.5 text-2xl font-bold tabular-nums">
                            {selectedMockExamAttemptData.attempt.percentage}%
                          </p>
                        )}
                        {selectedMockExamAttemptData.attempt.earnedPoints != null
                          && selectedMockExamAttemptData.attempt.totalPoints != null && (
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {selectedMockExamAttemptData.attempt.earnedPoints}/{selectedMockExamAttemptData.attempt.totalPoints} điểm
                            </p>
                          )}
                      </div>
                    </div>
                    <div className="space-y-5">
                      {selectedMockExamAttemptData.attempt.sections.map((section, sectionIndex) => (
                        <section key={`${section.title}-${sectionIndex}`} className="space-y-2.5">
                          <h3 className="border-b pb-2 font-semibold">{section.title}</h3>
                          {section.questions.map((question, questionIndex) => (
                            <article key={question.id} className="space-y-2 rounded-lg border p-3">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <h4 className="font-medium">Câu {questionIndex + 1}</h4>
                                  {question.prompt && <p className="mt-1 whitespace-pre-wrap text-sm">{question.prompt}</p>}
                                </div>
                                {selectedMockExamAttemptData.attempt.status === "SUBMITTED" && (
                                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${question.correct ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" : "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"}`}>
                                    {question.correct ? "Đúng" : "Sai"}
                                  </span>
                                )}
                              </div>
                              {question.imageUrl && (
                                <img src={question.imageUrl} alt={`Hình câu ${questionIndex + 1}`} className="max-h-60 max-w-full rounded-md border object-contain" />
                              )}
                              <div className="grid gap-1.5 sm:grid-cols-2">
                                {question.options.map((option, optionIndex) => (
                                  <div
                                    key={option.id}
                                    className={`flex items-start gap-2 rounded-md bg-muted/40 p-2.5 text-sm ${option.selected ? "ring-1 ring-primary/40" : ""} ${option.showCorrect ? "bg-emerald-50 ring-1 ring-emerald-400 dark:bg-emerald-950/25" : ""}`}
                                  >
                                    <span className="font-semibold text-muted-foreground">{String.fromCharCode(65 + optionIndex)}.</span>
                                    <div className="min-w-0 flex-1">
                                      {option.content && <p className="whitespace-pre-wrap">{option.content}</p>}
                                      {option.imageUrl && (
                                        <img src={option.imageUrl} alt={`Lựa chọn ${String.fromCharCode(65 + optionIndex)}`} className="mt-2 max-h-40 object-contain" />
                                      )}
                                      {option.selected && <p className="mt-1 text-xs font-medium text-primary">Học sinh chọn</p>}
                                      {option.showCorrect && <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">Đáp án đúng</p>}
                                    </div>
                                  </div>
                                ))}
                              </div>
                              {!question.options.some((option) => option.selected) && (
                                <p className="text-xs text-muted-foreground">Học sinh chưa chọn đáp án.</p>
                              )}
                            </article>
                          ))}
                        </section>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>
        )}

        {workbookGradingAttemptId && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget && workbookGradeSubmitFetcher.state === "idle") {
                setWorkbookGradingAttemptId(null);
              }
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="workbook-grading-title"
              className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl"
            >
              <div className="flex items-start justify-between gap-3 border-b p-4 sm:p-5">
                <div className="min-w-0">
                  <h2 id="workbook-grading-title" className="text-lg font-semibold">Chấm Sách bài tập</h2>
                  {workbookGradingFetcher.data && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {workbookGradingFetcher.data.student.name ?? workbookGradingFetcher.data.student.email}
                      {" · "}{workbookGradingFetcher.data.lesson.title}
                      {" · "}{workbookGradingFetcher.data.attempt.blockTitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Đóng cửa sổ chấm Sách bài tập"
                  disabled={workbookGradeSubmitFetcher.state !== "idle"}
                  onClick={() => setWorkbookGradingAttemptId(null)}
                  className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {workbookGradingFetcher.state === "loading" ? (
                <div className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />Đang tải bài làm...
                </div>
              ) : !workbookGradingFetcher.data ? (
                <p role="alert" className="p-8 text-center text-sm text-destructive">
                  Không tải được bài làm. Hãy đóng cửa sổ và mở lại thông báo.
                </p>
              ) : (
                <workbookGradeSubmitFetcher.Form
                  method="post"
                  action={`/teacher/courses/${workbookGradingFetcher.data.course.id}/lessons/${workbookGradingFetcher.data.lesson.id}/students/${workbookGradingFetcher.data.student.id}/workbook-history/attempts/${workbookGradingAttemptId}`}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <input type="hidden" name="intent" value="grade-workbook-dashboard" />
                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                    <p className="text-sm text-muted-foreground">
                      Đối chiếu từng câu đang chờ chấm với đáp án chuẩn.
                    </p>
                    {workbookGradeSubmitFetcher.data?.error && (
                      <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                        {workbookGradeSubmitFetcher.data.error}
                      </p>
                    )}
                    {workbookGradingFetcher.data.attempt.results
                      .filter((result) => result.teacherReviewPending)
                      .map((result) => (
                        <article key={result.id} className="space-y-2 rounded-lg border p-3 sm:p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <p className="text-xs font-medium text-muted-foreground">
                                {result.sectionTitle} · Câu {result.number}
                              </p>
                              {result.prompt && <p className="text-sm font-medium">{result.prompt}</p>}
                              {result.passage && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{result.passage}</p>}
                              <p className="text-sm">
                                <span className="text-muted-foreground">Học viên trả lời: </span>
                                {result.givenLabel || "Bỏ trống"}
                              </p>
                              <p className="text-sm">
                                <span className="text-muted-foreground">Đáp án chuẩn: </span>
                                <span className="font-medium">{result.correctAnswer || "Chưa cấu hình"}</span>
                              </p>
                            </div>
                            <label className="flex shrink-0 items-center gap-2 text-sm font-medium">
                              Kết quả
                              <select
                                name={`grade-${result.id}`}
                                required
                                defaultValue=""
                                className="rounded-md border bg-background px-2 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <option value="" disabled>Chọn</option>
                                <option value="correct">Đúng</option>
                                <option value="incorrect">Sai</option>
                              </select>
                            </label>
                          </div>
                        </article>
                      ))}
                  </div>
                  <footer className="flex justify-end gap-2 border-t p-4 sm:px-5">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={workbookGradeSubmitFetcher.state !== "idle"}
                      onClick={() => setWorkbookGradingAttemptId(null)}
                    >
                      Để sau
                    </Button>
                    <Button type="submit" disabled={workbookGradeSubmitFetcher.state !== "idle"}>
                      {workbookGradeSubmitFetcher.state !== "idle" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Lưu điểm
                    </Button>
                  </footer>
                </workbookGradeSubmitFetcher.Form>
              )}
            </section>
          </div>
        )}

        {pendingReviewClass && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget && reviewGradingFetcher.state === "idle") {
                closePendingReviewModal();
              }
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="pending-review-grading-title"
              className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl"
            >
              <header className="flex items-start justify-between gap-3 border-b px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <h2 id="pending-review-grading-title" className="font-semibold">Chấm bài ôn tập</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">{pendingReviewClass.name} · {pendingClassReviews.length} bài cần xử lý</p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng cửa sổ chấm bài ôn tập"
                  disabled={reviewGradingFetcher.state !== "idle"}
                  onClick={closePendingReviewModal}
                  className="shrink-0 rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                {reviewGradingFetcher.data?.error && (
                  <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    {reviewGradingFetcher.data.error}
                  </p>
                )}
                {pendingClassReviews.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground" role="status">
                    Không còn bài ôn tập nào cần xử lý.
                  </p>
                ) : (
                  pendingClassReviews.map((attempt) => {
                    const attemptGrades = attempt.questions.map((question) => ({
                      question,
                      correct: reviewGradeOverrides[`${attempt.id}:${question.id}`] ?? question.correct ?? question.suggestedCorrect,
                    }));
                    const gradedCount = attemptGrades.filter(({ correct }) => correct !== null).length;
                    const correctCount = attemptGrades.filter(({ correct }) => correct === true).length;
                    const expectedPercentage = attemptGrades.length > 0 && gradedCount === attemptGrades.length
                      ? Math.round((correctCount / attemptGrades.length) * 100)
                      : null;

                    return (
                      <section key={attempt.id} className="space-y-3 border-b pb-4 last:border-b-0">
                          <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold">{attempt.studentName}</h3>
                              <p className="mt-0.5 text-sm text-muted-foreground">{attempt.reviewSetTitle}</p>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {attempt.status === "GRADED" ? "Đã chấm · chờ trả" : "Chờ chấm"}
                            </span>
                          </div>
                          <reviewGradingFetcher.Form
                            method="post"
                            action={`/teacher/courses/${attempt.courseId}/progress/reviews/${attempt.reviewSetId}?classId=${encodeURIComponent(attempt.classId)}`}
                            className="space-y-3"
                          >
                            <input type="hidden" name="classId" value={attempt.classId} />
                            <input type="hidden" name="attemptId" value={attempt.id} />
                            <div className="space-y-3">
                              {attemptGrades.map(({ question, correct }, index) => (
                                <article key={question.id} className="space-y-3 rounded-lg border p-3 sm:p-4">
                                  <div className="flex flex-wrap items-start gap-2">
                                    <span className="mt-0.5 font-mono text-xs text-muted-foreground">{index + 1}.</span>
                                    <div className="min-w-0 flex-1 space-y-2">
                                      <p className="whitespace-pre-wrap text-sm font-medium">{question.prompt}</p>
                                      <p className="whitespace-pre-wrap text-sm">
                                        <span className="text-muted-foreground">Học viên trả lời: </span>
                                        {question.answer || <em className="text-muted-foreground">bỏ trống</em>}
                                      </p>
                                      <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                                        <span className="font-medium text-foreground">Đáp án chuẩn: </span>{question.correctAnswer}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="space-y-2 border-t pt-3">
                                    <input
                                      type="hidden"
                                      name={`grade-${question.id}`}
                                      value={correct === null ? "" : correct ? "correct" : "incorrect"}
                                    />
                                    <div className="flex gap-2" role="group" aria-label={`Chấm câu ${index + 1}`}>
                                      <Button
                                        type="button"
                                        size="sm"
                                        aria-pressed={correct === true}
                                        variant={correct === true ? "default" : "outline"}
                                        className={correct === true ? undefined : "hover:bg-primary hover:text-primary-foreground"}
                                        onClick={() => {
                                          setReviewGradeOverrides((current) => ({
                                            ...current,
                                            [`${attempt.id}:${question.id}`]: true,
                                          }));
                                          markReviewAttemptDirty(attempt.id);
                                        }}
                                      >
                                        <CheckCircle2 className="mr-1.5 h-4 w-4" />Đúng
                                      </Button>
                                      <Button
                                        type="button"
                                        size="sm"
                                        aria-pressed={correct === false}
                                        variant={correct === false ? "destructive" : "outline"}
                                        className={correct === false ? undefined : "hover:bg-destructive hover:text-destructive-foreground"}
                                        onClick={() => {
                                          setReviewGradeOverrides((current) => ({
                                            ...current,
                                            [`${attempt.id}:${question.id}`]: false,
                                          }));
                                          markReviewAttemptDirty(attempt.id);
                                        }}
                                      >
                                        <XCircle className="mr-1.5 h-4 w-4" />Sai
                                      </Button>
                                      {question.correct !== null && (
                                        <span className="self-center text-xs text-muted-foreground">
                                          Đã chấm trước: {question.correct ? "Đúng" : "Sai"}
                                        </span>
                                      )}
                                    </div>
                                    {question.correct === null && (
                                      <p className="text-xs text-muted-foreground">
                                        Gợi ý theo đáp án chuẩn và đáp án thay thế:{" "}
                                        <strong className="text-foreground">{question.suggestedCorrect ? "Đúng" : "Sai"}</strong>
                                      </p>
                                    )}
                                    <label
                                      htmlFor={`pending-review-feedback-${attempt.id}-${question.id}`}
                                      className="text-xs font-medium"
                                    >
                                      Đáp án/Nhận xét <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
                                    </label>
                                    <Textarea
                                      id={`pending-review-feedback-${attempt.id}-${question.id}`}
                                      name={`feedback-${question.id}`}
                                      defaultValue={question.feedback}
                                      maxLength={2000}
                                      rows={2}
                                      onChange={() => markReviewAttemptDirty(attempt.id)}
                                      placeholder="Nhập nhận xét hoặc đáp án thay thế"
                                    />
                                  </div>
                                </article>
                              ))}
                              {attempt.questions.length === 0 && (
                                <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                                  Bài ôn tập không có câu hỏi để chấm.
                                </p>
                              )}
                            </div>
                            <footer className="flex flex-wrap items-center justify-between gap-3 border-t p-4 sm:px-5">
                              <p className="text-sm text-muted-foreground">
                                Điểm dự kiến: {expectedPercentage === null
                                  ? `${gradedCount}/${attemptGrades.length} câu đã chấm`
                                  : `${expectedPercentage}%`}
                              </p>
                              <Button
                                type="submit"
                                name="intent"
                                value="return-review-grades"
                                disabled={reviewGradingFetcher.state !== "idle" || gradedCount !== attemptGrades.length || attemptGrades.length === 0}
                              >
                                {reviewGradingFetcher.state !== "idle" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {reviewGradingFetcher.state !== "idle" ? "Đang lưu..." : "Trả kết quả"}
                              </Button>
                            </footer>
                          </reviewGradingFetcher.Form>
                      </section>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        )}

        {unsavedReviewCloseTarget && (
          <div
            className="fixed inset-0 !mt-0 z-[60] flex items-center justify-center bg-black/50 p-4"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setUnsavedReviewCloseTarget(null);
            }}
          >
            <section
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="unsaved-review-confirmation-title"
              aria-describedby="unsaved-review-confirmation-description"
              className="w-full max-w-md rounded-xl border bg-background p-5 shadow-xl sm:p-6"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <TriangleAlert className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 id="unsaved-review-confirmation-title" className="text-base font-semibold">
                    Bạn chưa gửi phần chấm
                  </h2>
                  <p id="unsaved-review-confirmation-description" className="mt-1.5 text-sm leading-6 text-muted-foreground">
                    Điểm và nhận xét bạn vừa nhập sẽ bị mất nếu đóng cửa sổ này.
                  </p>
                </div>
              </div>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  autoFocus
                  onClick={() => setUnsavedReviewCloseTarget(null)}
                  className="w-full sm:w-auto"
                >
                  Tiếp tục chấm
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={discardUnsavedReviewChanges}
                  className="w-full sm:w-auto"
                >
                  Đóng và bỏ thay đổi
                </Button>
              </div>
            </section>
          </div>
        )}

        {pendingGrammarClass && gradingAttemptId && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="grammar-grading-title"
              className="flex max-h-[90vh] w-full max-w-[780px] flex-col overflow-hidden rounded-xl border bg-background shadow-2xl"
            >
              <header className="flex items-start justify-between gap-4 border-b px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setGradingAttemptId(null);
                        setGradingQueueIndex(null);
                        setGradingComplete(false);
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border bg-muted/50 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                      Danh sách bài
                    </button>
                    {gradingQueueIndex != null && (
                      <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                        Bài {gradingQueueIndex + 1}/{gradingQueue.length}
                      </span>
                    )}
                    <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                      {pendingGrammarClass.name}
                    </span>
                  </div>
                  <h2 id="grammar-grading-title" className="mt-1.5 truncate text-lg font-bold">
                    Chấm bài ngữ pháp{gradingData ? ` · ${gradingData.student.name ?? gradingData.student.email}` : ""}
                  </h2>
                  {gradingData && (
                    <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
                      {gradingData.course.title} · {gradingData.lesson.title} · {gradingData.attempt.sectionTitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Đóng cửa sổ chấm bài"
                  onClick={() => {
                    setGradingAttemptId(null);
                    setGradingQueueIndex(null);
                    setGradingComplete(false);
                  }}
                  className="shrink-0 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              {gradingFetcher.state === "loading" ? (
                <div className="flex min-h-48 items-center justify-center gap-2 bg-muted/30 p-8 text-sm text-muted-foreground">
                  <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  Đang tải bài làm...
                </div>
              ) : !gradingData ? (
                <div role="alert" className="bg-muted/30 p-8 text-center text-sm text-destructive">
                  Không tải được bài làm. Hãy quay lại danh sách và thử mở lại bài.
                </div>
              ) : (
                <gradeSubmitFetcher.Form
                  method="post"
                  action={`/teacher/courses/${gradingData.course.id}/lessons/${gradingData.lesson.id}/students/${gradingData.student.id}/grammar-history/attempts/${gradingAttemptId}`}
                  onSubmit={() => {
                    handledGradeAttemptId.current = null;
                  }}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <input type="hidden" name="intent" value="grade-grammar-fill-dashboard" />
                  <input type="hidden" name="grades" value={JSON.stringify(grades)} />
                  <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto bg-muted/30 p-4 sm:p-5">
                    {gradeSubmitFetcher.data?.error && gradeSubmitFetcher.data.attemptId === gradingAttemptId && (
                      <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                        {gradeSubmitFetcher.data.error}
                      </p>
                    )}
                    {gradingData.attempt.results.length > 0 && (
                      <QuestionResultFilter
                        value={grammarQuestionFilter}
                        onChange={setGrammarQuestionFilter}
                        options={[
                          { value: "all", label: "Tất cả", count: grammarQuestionFilterCounts.all },
                          { value: "correct", label: "Đúng", count: grammarQuestionFilterCounts.correct },
                          { value: "incorrect", label: "Sai", count: grammarQuestionFilterCounts.incorrect },
                        ]}
                      />
                    )}
                    {visibleGrammarResults.map(({ result, index, grade }) => {
                      if (!grade) return null;
                      const feedbackKey = `${gradingAttemptId}:${result.id}`;
                      const isFeedbackExpanded = expandedGrammarFeedbackIds.has(feedbackKey);
                      return (
                        <article key={`${result.id}-${index}`} className="space-y-3.5 rounded-xl border bg-card p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 text-sm font-bold">
                              <span className="mr-1 text-primary">{index + 1}.</span>
                              <span className="content-text hanzi-display">{result.prompt}</span>
                            </div>
                            <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                              {GRAMMAR_QUESTION_META[result.type].label}
                            </span>
                          </div>

                          <div className="space-y-2 rounded-xl border border-border/80 bg-muted/35 p-3.5 text-[13px]">
                            {result.type === "ARRANGE" && result.givenTokens && (
                              <p className="text-xs text-muted-foreground">Từ đã chọn: {result.givenTokens.join(" / ")}</p>
                            )}
                            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-2">
                              <span className="shrink-0 text-xs font-medium text-muted-foreground sm:w-28">Học viên trả lời:</span>
                              <span className={`min-w-0 whitespace-pre-wrap break-words font-semibold ${grade.correct ? "text-success" : "text-destructive"}`}>
                                {result.given || <em className="font-normal text-muted-foreground">Bỏ trống</em>}
                              </span>
                            </div>
                            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-2">
                              <span className="shrink-0 text-xs font-medium text-muted-foreground sm:w-28">Đáp án chuẩn:</span>
                              <span className="content-text hanzi-display min-w-0 whitespace-pre-wrap break-words font-semibold">{result.correctAnswer}</span>
                            </div>
                            {result.hint && (
                              <p className="border-t border-border/70 pt-2 text-xs leading-relaxed text-muted-foreground">
                                Gợi ý chấm: <span className="whitespace-pre-line text-foreground/80">{result.hint}</span>
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="flex items-center gap-2" role="group" aria-label={`Chấm câu ${index + 1}`}>
                                <Button
                                  type="button"
                                  aria-pressed={grade.correct}
                                  onClick={() => updateGrade(result.id, { correct: true })}
                                  className={`h-8 rounded-lg px-3 text-xs ${grade.correct ? "bg-success text-success-foreground hover:bg-success/90" : ""}`}
                                  variant={grade.correct ? "default" : "outline"}
                                >
                                  <CheckCircle2 aria-hidden="true" className="mr-1.5 h-4 w-4" />Đúng
                                </Button>
                                <Button
                                  type="button"
                                  aria-pressed={!grade.correct}
                                  onClick={() => updateGrade(result.id, { correct: false })}
                                  className="h-8 rounded-lg px-3 text-xs"
                                  variant={!grade.correct ? "destructive" : "outline"}
                                >
                                  <XCircle aria-hidden="true" className="mr-1.5 h-4 w-4" />Sai
                                </Button>
                              </div>
                              <span className="text-xs text-muted-foreground">
                                Tự chấm: <strong className="text-foreground">{result.autoCorrect ? "Đúng" : "Sai"}</strong>
                              </span>
                            </div>
                            <button
                              type="button"
                              aria-expanded={isFeedbackExpanded}
                              aria-controls={`dashboard-teacher-feedback-${result.id}`}
                              onClick={() => setExpandedGrammarFeedbackIds((current) => {
                                const next = new Set(current);
                                if (next.has(feedbackKey)) next.delete(feedbackKey);
                                else next.add(feedbackKey);
                                return next;
                              })}
                              className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <MessageCircle aria-hidden="true" className="h-3.5 w-3.5" />
                              {isFeedbackExpanded ? "Ẩn / sửa nhận xét" : "Thêm nhận xét"}
                            </button>
                          </div>
                          {isFeedbackExpanded && (
                            <div className="pt-1">
                              <label htmlFor={`dashboard-teacher-feedback-${result.id}`} className="sr-only">
                                Nhận xét thêm cho câu {index + 1}
                              </label>
                              <Textarea
                                id={`dashboard-teacher-feedback-${result.id}`}
                                value={grade.teacherFeedback}
                                rows={1}
                                onChange={(event) => updateGrade(result.id, { teacherFeedback: event.target.value })}
                                placeholder="Nhận xét thêm cho học viên (không bắt buộc)..."
                                className="h-9 min-h-9 resize-y px-3 py-2 text-xs"
                              />
                            </div>
                          )}
                        </article>
                      );
                    })}
                    {gradingData.attempt.results.length > 0 && visibleGrammarResults.length === 0 && (
                      <p className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
                        Không có câu nào thuộc bộ lọc này.
                      </p>
                    )}
                    {gradingData.attempt.results.length === 0 && (
                      <p className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
                        Bài làm không có dữ liệu câu trả lời để chấm.
                      </p>
                    )}
                  </div>
                  <footer className="flex flex-col gap-3 border-t bg-background px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-medium text-muted-foreground">Điểm dự kiến:</span>
                      <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-[13px] font-bold text-primary">
                        {grades.length ? `${Math.round((grades.filter((grade) => grade.correct).length / grades.length) * 100)}%` : "—"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Đã chấm {grades.length}/{gradingData.attempt.results.length} câu
                      </span>
                    </div>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row">
                      <Button type="button" variant="outline" className="h-[38px] px-3.5 text-[13px]" onClick={() => {
                        setPendingGrammarClassId(null);
                        setGradingAttemptId(null);
                        setGradingQueueIndex(null);
                        setGradingComplete(false);
                      }}>Đóng</Button>
                      <Button
                        type="submit"
                        className="h-[38px] px-4 text-[13px]"
                        disabled={gradeSubmitFetcher.state === "submitting" || grades.length !== gradingData.attempt.results.length || grades.length === 0}
                      >
                        {gradeSubmitFetcher.state === "submitting"
                          ? "Đang lưu..."
                          : gradingQueueIndex != null && gradingQueueIndex < gradingQueue.length - 1
                            ? "Lưu & chấm bài tiếp"
                            : "Lưu điểm"}
                      </Button>
                    </div>
                  </footer>
                </gradeSubmitFetcher.Form>
              )}
            </section>
          </div>
        )}
        {pendingGrammarClass && gradingComplete && (
          <div
            className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6"
            role="presentation"
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="grammar-grading-complete-title"
              className="w-full max-w-md rounded-xl border bg-background p-6 text-center shadow-xl"
            >
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
              <h2 id="grammar-grading-complete-title" className="mt-3 text-lg font-semibold">Đã chấm xong</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Bạn đã chấm {gradingQueue.length} bài của lớp {pendingGrammarClass.name}.
              </p>
              <Button
                type="button"
                className="mt-5"
                onClick={() => {
                  setPendingGrammarClassId(null);
                  setGradingQueue([]);
                  setGradingQueueIndex(null);
                  setGradingComplete(false);
                }}
              >
                Đóng
              </Button>
            </section>
          </div>
        )}
        {classLeaderboards.length > 0 && (
          <>
            <Button
              type="button"
              size="icon"
              className="fixed bottom-5 right-5 z-40 h-12 w-12 rounded-full shadow-lg"
              aria-label="Mở bảng vàng lớp học"
              aria-haspopup="dialog"
              aria-expanded={isLeaderboardOpen}
              title="Bảng vàng"
              onClick={() => setIsLeaderboardOpen(true)}
            >
              <Trophy className="h-5 w-5" />
            </Button>

            {isLeaderboardOpen && selectedLeaderboard && (
              <div
                className="fixed inset-0 !mt-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6"
                role="presentation"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) setIsLeaderboardOpen(false);
                }}
              >
                <section
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="teacher-leaderboard-title"
                  ref={leaderboardDialogRef}
                  tabIndex={-1}
                  className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-2xl"
                >
                  <header className="flex shrink-0 items-center justify-between border-b px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
                      <h2 id="teacher-leaderboard-title" className="font-semibold">Bảng vàng</h2>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      ref={leaderboardCloseButtonRef}
                      aria-label="Đóng bảng vàng"
                      onClick={() => setIsLeaderboardOpen(false)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </header>
                  <div className="space-y-3 overflow-y-auto p-3 sm:p-4">
                    <div role="tablist" aria-label="Chọn lớp trong bảng vàng" className="flex gap-2 overflow-x-auto border-b pb-2">
                      {classLeaderboards.map((classLeaderboard) => (
                        <button
                          key={classLeaderboard.id}
                          type="button"
                          role="tab"
                          id={`teacher-leaderboard-tab-${classLeaderboard.id}`}
                          aria-selected={selectedLeaderboard.id === classLeaderboard.id}
                          aria-controls="teacher-leaderboard-panel"
                          onClick={() => setSelectedLeaderboardClassId(classLeaderboard.id)}
                          className={`shrink-0 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                            selectedLeaderboard.id === classLeaderboard.id
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                          }`}
                        >
                          {classLeaderboard.className}
                          {classLeaderboard.isMyClass && (
                            <span className="ml-2 rounded-full bg-background/20 px-2 py-0.5 text-[11px] font-semibold">
                              Lớp bạn đang dạy
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                    <Card
                      role="tabpanel"
                      id="teacher-leaderboard-panel"
                      aria-labelledby={`teacher-leaderboard-tab-${selectedLeaderboard.id}`}
                    >
                      <CardContent className="p-4">
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold">{selectedLeaderboard.className}</h3>
                            <p className="text-xs text-muted-foreground">{selectedLeaderboard.title}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Xếp theo tiến độ khóa học; nếu bằng nhau, ưu tiên thời gian học rồi lượt vào.
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                            {selectedLeaderboard.students.length} học viên
                          </span>
                        </div>
                        <div className="max-h-[min(30rem,65vh)] overflow-auto">
                          <table className="w-full min-w-[520px] text-xs">
                            <thead>
                              <tr className="sticky top-0 border-b bg-background text-left text-muted-foreground">
                                <th scope="col" className="px-2 py-2 font-medium">#</th>
                                <th scope="col" className="px-2 py-2 font-medium">Học viên</th>
                                <th scope="col" className="w-[30%] px-2 py-2 font-medium">Tiến độ</th>
                                <th scope="col" className="w-[40%] px-2 py-2 font-medium">Thời gian học</th>
                                <th scope="col" className="px-2 py-2 text-right font-medium">Lượt vào</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedLeaderboard.students.map((student, index) => {
                                const rankTone = index === 0
                                  ? "bg-amber-100 text-amber-800"
                                  : index === 1
                                    ? "bg-slate-100 text-slate-700"
                                    : index === 2
                                      ? "bg-orange-100 text-orange-800"
                                      : "text-muted-foreground";
                                return (
                                  <tr key={student.userId} className="border-b last:border-0">
                                    <td className="px-2 py-2">
                                      <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${rankTone}`}>
                                        {index + 1}
                                      </span>
                                    </td>
                                    <td className="px-2 py-2 font-medium">{student.name}</td>
                                    <td className="px-2 py-2">
                                      <span className="whitespace-nowrap tabular-nums">{student.progressPercent}%</span>
                                      <div
                                        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                                        role="progressbar"
                                        aria-label={`Tiến độ khóa học của ${student.name}`}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        aria-valuenow={student.progressPercent}
                                      >
                                        <div className="h-full rounded-full bg-primary" style={{ width: `${student.progressPercent}%` }} />
                                      </div>
                                    </td>
                                    <td className="px-2 py-2">
                                      <span className="whitespace-nowrap tabular-nums">{formatLeaderboardStudyTime(student.totalSeconds)}</span>
                                    </td>
                                    <td className="px-2 py-2 text-right tabular-nums">{student.visitCount}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </section>
              </div>
            )}
          </>
        )}

        {selectedTranslationSubmission && (
          <div className="fixed inset-0 !mt-0 z-[60] flex items-center justify-center bg-black/50 p-3 sm:p-6" role="presentation">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="translation-grading-title"
              className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl"
            >
              <header className="flex shrink-0 items-start justify-between gap-3 border-b p-4 sm:p-5">
                <div className="min-w-0">
                  <h2 id="translation-grading-title" className="text-lg font-semibold">
                    Chấm bài {selectedIsHskPracticeSubmission ? "Luyện tập HSK" : "Luyện dịch"}
                  </h2>
                  {selectedTranslationClass && (
                    <p className="mt-1 text-sm font-medium text-primary">
                      {selectedTranslationLessonOrder && selectedTranslationClass.lessons.length > 0
                        ? `Bài ${selectedTranslationLessonOrder}/${selectedTranslationClass.lessons.length} · `
                        : ""}
                      LỚP {selectedTranslationClass.name} HSK {selectedTranslationClass.course.hskLevel} {selectedTranslationClass.course.title}
                      {formatSchedule(selectedTranslationClass.schedule) ? ` ${formatSchedule(selectedTranslationClass.schedule)}` : ""}
                    </p>
                  )}
                    <p className="mt-1 text-sm text-muted-foreground">
                      {selectedTranslationSubmission.student?.name ?? selectedTranslationSubmission.student?.email}
                      {" · "}{selectedTranslationSubmission.lesson.title}
                    </p>
                </div>
                <button type="button" aria-label={`Đóng bài ${selectedIsHskPracticeSubmission ? "luyện tập HSK" : "luyện dịch"}`} onClick={() => {
                  handledTranslationGradeSubmissionId.current = null;
                  setSelectedTranslationSubmissionId(null);
                }} className="rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <X className="h-4 w-4" />
                </button>
              </header>

              <div ref={translationGradingContentRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                <p className="text-sm text-muted-foreground">
                  {selectedIsHskPracticeSubmission
                    ? "Đối chiếu câu trả lời với đáp án tham khảo rồi đánh giá từng câu. Bạn có thể đổi lựa chọn trước khi lưu."
                    : "Gợi ý tự chấm dựa trên đáp án mẫu và đáp án khác được chấp nhận; hãy kiểm tra trước khi lưu. Bạn có thể đổi lựa chọn Đúng/Sai."}
                </p>
                <div className="space-y-2">
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Lọc câu theo kết quả chấm">
                    {translationQuestionFilterOptions.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={translationQuestionFilter === option.value}
                        onClick={() => setTranslationQuestionFilter(option.value)}
                        className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                          translationQuestionFilter === option.value
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        {option.label} ({translationQuestionFilterCounts[option.value]})
                      </button>
                    ))}
                  </div>
                  {visibleTranslationQuestionCount === 0 && selectedTranslationAnswers.length > 0 ? (
                    <p role="status" className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
                      Không có câu nào trong bộ lọc này.
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground" aria-live="polite">
                      Hiển thị {visibleTranslationQuestionCount}/{selectedTranslationAnswers.length} câu
                    </p>
                  )}
                </div>
                {selectedTranslationAnswers.map((item, index) => {
                  const questionId = item.questionId ?? "";
                  const grade = questionId ? translationQuestionGrades[questionId] : null;
                  const isVisible = translationQuestionFilter === "all"
                    || (translationQuestionFilter === "correct" && grade === true)
                    || (translationQuestionFilter === "incorrect" && grade === false)
                    || (translationQuestionFilter === "ungraded" && typeof grade !== "boolean");
                  const autoCorrect = suggestTranslationAnswerCorrect(
                    typeof item.answer === "string" ? item.answer : "",
                    typeof item.sampleAnswer === "string" ? item.sampleAnswer : "",
                    item.acceptedAnswers ?? [],
                  );
                  return (
                    <article key={questionId || index} hidden={!isVisible} className="space-y-3 rounded-lg border p-4">
                      <div className="flex items-start gap-2">
                        <span className="mt-1 text-xs text-muted-foreground">{index + 1}.</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="content-text whitespace-pre-wrap text-lg">{item.prompt || "Không có đề bài"}</p>
                            {!item.answer && (
                              <span className="rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
                                Chưa nhập câu trả lời
                              </span>
                            )}
                          </div>
                          <p className="content-text mt-2 whitespace-pre-wrap text-sm">
                            <span className="text-muted-foreground">Học viên trả lời: </span>
                            {item.answer || <em className="text-muted-foreground">bỏ trống</em>}
                          </p>
                          {item.sampleAnswer && (
                            <p className="content-text mt-2 whitespace-pre-wrap text-sm">
                              <span className="text-muted-foreground">Đáp án chuẩn: </span>
                              <span className="font-medium">{item.sampleAnswer}</span>
                            </p>
                          )}
                          {item.acceptedAnswers && item.acceptedAnswers.length > 0 && (
                            <p className="content-text mt-2 whitespace-pre-wrap text-sm">
                              <span className="text-muted-foreground">Đáp án khác được chấp nhận: </span>
                              <span className="font-medium">{item.acceptedAnswers.join(" · ")}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="space-y-2 border-t pt-3">
                        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Chấm câu ${index + 1}`}>
                          <Button
                            type="button"
                            size="sm"
                            variant={grade === true ? "default" : "outline"}
                            aria-pressed={grade === true}
                            disabled={!questionId || TranslationGradeFetcher.state === "submitting"}
                            onClick={() => setTranslationQuestionGrades((current) => ({ ...current, [questionId]: true }))}
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                            Đúng
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={grade === false ? "destructive" : "outline"}
                            aria-pressed={grade === false}
                            disabled={!questionId || TranslationGradeFetcher.state === "submitting"}
                            onClick={() => setTranslationQuestionGrades((current) => ({ ...current, [questionId]: false }))}
                          >
                            <XCircle className="mr-1.5 h-4 w-4" aria-hidden="true" />
                            Sai
                          </Button>
                          {!selectedIsHskPracticeSubmission && (
                            <span className="text-xs text-muted-foreground">
                              Gợi ý tự chấm: {autoCorrect === null ? "Chưa đủ dữ liệu" : autoCorrect ? "Đúng" : "Sai"}
                            </span>
                          )}
                        </div>
                        <label htmlFor={`translation-comment-${questionId || index}`} className="text-xs font-medium">
                          Đáp án/Nhận xét <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
                        </label>
                        <Textarea
                          id={`translation-comment-${questionId || index}`}
                          name={`translation-comment-${questionId}`}
                          form="translation-grade-form"
                          defaultValue={item.teacherComment ?? ""}
                          placeholder="Nhập nhận xét hoặc đáp án thay thế"
                          rows={3}
                          className="resize-y"
                        />
                      </div>
                    </article>
                  );
                })}
                {selectedTranslationAnswers.length === 0 && (
                  <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-3 text-sm text-destructive">Không đọc được nội dung bài làm.</p>
                )}
                <div className="space-y-2 rounded-lg border p-4">
                  <label htmlFor="translation-comment" className="text-xs font-medium">
                    Nhận xét chung <span className="font-normal text-muted-foreground">(không bắt buộc)</span>
                  </label>
                  <Textarea
                    key={selectedTranslationSubmission.id}
                    id="translation-comment"
                    name="teacherComment"
                    form="translation-grade-form"
                    defaultValue={selectedTranslationSubmission.teacherComment ?? ""}
                    placeholder="Nhận xét ưu điểm và điểm cần cải thiện..."
                    rows={3}
                    className="resize-y"
                  />
                </div>
              </div>

              <TranslationGradeFetcher.Form
                method="post"
                id="translation-grade-form"
                onSubmit={() => { handledTranslationGradeSubmissionId.current = selectedTranslationSubmission.id; }}
                className="shrink-0 border-t bg-background"
              >
                <input type="hidden" name="intent" value="grade-translation" />
                <input type="hidden" name="submissionId" value={selectedTranslationSubmission.id} />
                <input
                  type="hidden"
                  name="questionGrades"
                  value={JSON.stringify(selectedTranslationAnswers.map((item) => ({
                    questionId: item.questionId,
                    correct: item.questionId ? translationQuestionGrades[item.questionId] : null,
                  })))}
                />
                {TranslationGradeFetcher.data?.error
                  && handledTranslationGradeSubmissionId.current === selectedTranslationSubmission.id && (
                    <p role="alert" className="px-4 pt-3 text-sm text-destructive sm:px-5">{TranslationGradeFetcher.data.error}</p>
                  )}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 sm:px-5">
                  <p className="text-sm text-muted-foreground" aria-live="polite">
                    Điểm dự kiến: {correctTranslationQuestionCount}/{selectedTranslationAnswers.length} câu đúng
                    {expectedTranslationPercentage !== null && ` · ${expectedTranslationPercentage}%`}
                    {gradedTranslationQuestionCount < selectedTranslationAnswers.length
                      && ` · Đã chọn ${gradedTranslationQuestionCount}/${selectedTranslationAnswers.length} câu`}
                  </p>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={() => {
                      handledTranslationGradeSubmissionId.current = null;
                      setSelectedTranslationSubmissionId(null);
                    }}>Đóng</Button>
                    <Button
                      type="submit"
                      disabled={TranslationGradeFetcher.state === "submitting" || !translationQuestionsFullyGraded}
                    >
                      {TranslationGradeFetcher.state === "submitting"
                        ? "Đang lưu..."
                        : nextTranslationSubmission
                          ? "Lưu & chấm bài tiếp"
                          : selectedTranslationSubmission.status === "GRADED"
                            ? "Cập nhật kết quả"
                            : "Lưu điểm"}
                    </Button>
                  </div>
                </div>
              </TranslationGradeFetcher.Form>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
