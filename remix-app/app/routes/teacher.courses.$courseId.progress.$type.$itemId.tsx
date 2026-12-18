import { Prisma } from "@prisma/client";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, useActionData, useLoaderData } from "react-router";
import { ArrowLeft, Eye, FileCheck2, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "~/components/layout/app-shell";
import { EmptyState } from "~/components/common/empty-state";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import type { CourseAssessmentAnswerValue } from "~/lib/course-assessment";
import {
  calculateCourseAssessmentResult,
  courseAssessmentQuestionNeedsTeacherGrading,
  readCourseAssessmentSnapshot,
} from "~/lib/course-assessment";
import { getCourseById, isTeacherOfCourse } from "~/lib/db.server";
import { isReviewAnswerCorrect } from "~/lib/review-answer";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readAssessmentAnswerMap(value: unknown): Record<string, CourseAssessmentAnswerValue> {
  if (!isRecord(value)) return {};
  const answers: Record<string, CourseAssessmentAnswerValue> = {};
  for (const [questionId, answer] of Object.entries(value)) {
    if (typeof answer === "string") answers[questionId] = answer;
    else if (Array.isArray(answer) && answer.every((item) => typeof item === "string")) {
      answers[questionId] = answer;
    }
  }
  return answers;
}

function hasAssessmentAnswer(value: CourseAssessmentAnswerValue | undefined) {
  return Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.trim().length > 0;
}

function readAssessmentGrades(value: unknown) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([questionId, grade]) => {
      if (!isRecord(grade) || typeof grade.score !== "number" || !Number.isFinite(grade.score)) return [];
      return [[questionId, {
        score: grade.score,
        feedback: typeof grade.feedback === "string" ? grade.feedback : "",
      }]];
    }),
  );
}

export async function action({ request, params }: ActionFunctionArgs) {
  const user = await requireRole(request, ["teacher"]);
  const course = await getCourseById(params.courseId!);
  if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });
  if (params.type !== "reviews" && params.type !== "assessments") {
    throw new Response("Không tìm thấy nội dung tiến độ", { status: 404 });
  }
  if (!await isTeacherOfCourse(user.id, course.id)) throw new Response("Không có quyền truy cập", { status: 403 });

  const formData = await request.formData();
  const intent = formData.get("intent");
  if (params.type === "assessments") {
    if (intent !== "grade-course-assessment") {
      throw new Response("Yêu cầu không hợp lệ", { status: 400 });
    }
    const classId = formData.get("classId");
    const attemptId = formData.get("attemptId");
    if (typeof classId !== "string" || typeof attemptId !== "string") {
      throw new Response("Thiếu thông tin bài kiểm tra", { status: 400 });
    }

    const [classroom, assessment] = await Promise.all([
      prisma.class.findFirst({
        where: { id: classId, courseId: course.id, teacherId: user.id },
        select: { id: true },
      }),
      prisma.courseAssessment.findFirst({
        where: { id: params.itemId, courseId: course.id, status: "PUBLISHED" },
        select: { id: true, title: true },
      }),
    ]);
    if (!classroom) throw new Response("Không tìm thấy lớp học", { status: 404 });
    if (!assessment) throw new Response("Không tìm thấy đề kiểm tra đã phát hành", { status: 404 });

    const attempt = await prisma.courseAssessmentAttempt.findFirst({
      where: { id: attemptId, assessmentId: assessment.id },
      select: {
        id: true,
        userId: true,
        status: true,
        questionSnapshot: true,
        answers: true,
        grades: true,
        passScore: true,
        pendingManualCount: true,
      },
    });
    if (!attempt) throw new Response("Không tìm thấy bài làm", { status: 404 });
    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: attempt.userId, courseId: course.id } },
      select: { classId: true },
    });
    if (enrollment?.classId !== classroom.id) throw new Response("Bài làm không thuộc lớp này", { status: 403 });
    if (attempt.status !== "SUBMITTED" || attempt.pendingManualCount < 1) {
      return { error: "Bài làm này không còn câu nào chờ chấm." };
    }

    const questions = readCourseAssessmentSnapshot(attempt.questionSnapshot).flatMap((section) => section.questions);
    const answers = readAssessmentAnswerMap(attempt.answers);
    const manualQuestions = questions.filter((question) =>
      courseAssessmentQuestionNeedsTeacherGrading(question.type, question.payload)
      && hasAssessmentAnswer(answers[question.id]),
    );
    // Existing attempts may have auto-graded translations before they became teacher-graded.
    if (manualQuestions.length < attempt.pendingManualCount) {
      return { error: "Danh sách câu chờ chấm không khớp với bài làm. Hãy tải lại trang trước khi chấm." };
    }

    const scores: Record<string, number> = {};
    const submittedGrades: Array<{ questionId: string; score: number; feedback: string }> = [];
    for (const question of manualQuestions) {
      const rawScore = formData.get(`score-${question.id}`);
      if (typeof rawScore !== "string" || rawScore.trim() === "") {
        return { error: "Hãy nhập điểm cho từng câu đang chờ chấm." };
      }
      const score = Number(rawScore);
      if (!Number.isFinite(score) || score < 0 || score > question.points) {
        return { error: `Điểm câu hỏi phải nằm trong khoảng 0–${question.points}.` };
      }
      scores[question.id] = score;
      const rawFeedback = formData.get(`feedback-${question.id}`);
      submittedGrades.push({
        questionId: question.id,
        score,
        feedback: typeof rawFeedback === "string" ? rawFeedback.trim().slice(0, 2000) : "",
      });
    }

    const result = calculateCourseAssessmentResult(questions, answers, scores, attempt.passScore);
    if (result.pendingManualCount !== 0 || result.percentage === null || result.passed === null) {
      return { error: "Chưa thể hoàn tất chấm điểm. Hãy kiểm tra lại các câu trả lời." };
    }
    const gradedAt = new Date();
    const savedGrades = {
      ...readAssessmentGrades(attempt.grades),
      ...Object.fromEntries(submittedGrades.map((grade) => [
        grade.questionId,
        {
          score: grade.score,
          feedback: grade.feedback,
          teacherId: user.id,
          gradedAt: gradedAt.toISOString(),
        },
      ])),
    };

    const updated = await prisma.$transaction(async (transaction) => {
      const saved = await transaction.courseAssessmentAttempt.updateMany({
        where: {
          id: attempt.id,
          status: "SUBMITTED",
          pendingManualCount: { gt: 0 },
        },
        data: {
          grades: savedGrades as Prisma.InputJsonValue,
          totalPoints: result.totalPoints,
          earnedPoints: result.earnedPoints,
          percentage: result.percentage,
          passed: result.passed,
          pendingManualCount: 0,
          status: "GRADED",
        },
      });
      if (saved.count !== 1) return false;
      await transaction.userNotification.create({
        data: {
          recipientId: attempt.userId,
          actorId: user.id,
          kind: "COURSE_ASSESSMENT_GRADED",
          entityId: attempt.id,
          title: "Đề kiểm tra đã được chấm",
          message: `Giáo viên đã chấm đề “${assessment.title}”. Kết quả đã được cập nhật.`,
          targetUrl: `/student/courses/${encodeURIComponent(course.id)}/assessments/${encodeURIComponent(assessment.id)}/attempts/${encodeURIComponent(attempt.id)}`,
        },
      });
      return true;
    });
    if (!updated) return { error: "Bài làm đã được cập nhật ở nơi khác. Hãy tải lại trang." };
    return { success: true as const, attemptId: attempt.id };
  }

  if (intent !== "return-review-grades") {
    throw new Response("Yêu cầu không hợp lệ", { status: 400 });
  }
  const classId = formData.get("classId");
  const attemptId = formData.get("attemptId");
  if (typeof classId !== "string" || typeof attemptId !== "string") {
    throw new Response("Thiếu thông tin bài làm", { status: 400 });
  }

  const [classroom, reviewSet] = await Promise.all([
    prisma.class.findFirst({
      where: { id: classId, courseId: course.id, teacherId: user.id },
      select: { id: true },
    }),
    prisma.courseReviewSet.findFirst({
      where: { id: params.itemId, courseId: course.id },
      select: {
        id: true,
        title: true,
        questions: { orderBy: [{ order: "asc" }, { id: "asc" }], select: { id: true } },
      },
    }),
  ]);
  if (!classroom) throw new Response("Không tìm thấy lớp học", { status: 404 });
  if (!reviewSet) throw new Response("Không tìm thấy bộ ôn tập", { status: 404 });

  const attempt = await prisma.courseReviewAttempt.findFirst({
    where: { id: attemptId, reviewSetId: reviewSet.id },
    select: { id: true, userId: true, status: true },
  });
  if (!attempt) throw new Response("Không tìm thấy bài làm", { status: 404 });
  const enrollment = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: attempt.userId, courseId: course.id } },
    select: { classId: true },
  });
  if (enrollment?.classId !== classroom.id) throw new Response("Bài làm không thuộc lớp này", { status: 403 });
  if (attempt.status === "RETURNED") return { error: "Bài làm này đã được trả kết quả." };
  if (reviewSet.questions.length === 0) return { error: "Bộ ôn tập chưa có câu hỏi để chấm." };

  const grades = reviewSet.questions.map((question) => {
    const rawCorrect = formData.get(`grade-${question.id}`);
    const correct = rawCorrect === "correct" ? true : rawCorrect === "incorrect" ? false : null;
    const rawFeedback = formData.get(`feedback-${question.id}`);
    const feedback = typeof rawFeedback === "string" ? rawFeedback.trim().slice(0, 2000) : "";
    return { questionId: question.id, correct, feedback };
  });
  const complete = grades.every((grade) => typeof grade.correct === "boolean");
  if (!complete) {
    return { error: "Hãy chấm đúng hoặc chưa đúng cho tất cả câu trước khi trả kết quả." };
  }

  const correctCount = grades.filter((grade) => grade.correct === true).length;
  const percentage = complete ? Math.round((correctCount / reviewSet.questions.length) * 100) : 0;
  const result = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.courseReviewAttempt.updateMany({
      where: { id: attempt.id, status: { in: ["SUBMITTED", "GRADED"] } },
      data: {
        grades,
        teacherId: user.id,
        gradedAt: complete ? new Date() : null,
        correctCount: complete ? correctCount : 0,
        percentage,
        status: "RETURNED",
        returnedAt: new Date(),
      },
    });
    if (updated.count !== 1) return false;
    await transaction.userNotification.create({
      data: {
        recipientId: attempt.userId,
        actorId: user.id,
        kind: "REVIEW_RESULT_RETURNED",
        entityId: attempt.id,
        title: "Kết quả ôn tập đã được trả",
        message: `Giáo viên đã chấm bộ ôn tập “${reviewSet.title}”. Hãy xem điểm và nhận xét của bạn nhé.`,
        targetUrl: `/student/courses/${encodeURIComponent(course.id)}/reviews/${encodeURIComponent(reviewSet.id)}`,
      },
    });
    return true;
  });

  if (!result) return { error: "Bài làm đã được cập nhật ở nơi khác. Hãy tải lại trang." };
  return { success: true as const, attemptId: attempt.id, returned: true as const };
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["teacher"]);
  const requestedAttemptId = new URL(request.url).searchParams.get("attemptId");
  const course = await getCourseById(params.courseId!);
  if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });

  const allowed = await isTeacherOfCourse(user.id, course.id);
  if (!allowed) throw new Response("Không có quyền truy cập", { status: 403 });
  if (params.type !== "reviews" && params.type !== "mock-exams" && params.type !== "assessments") {
    throw new Response("Không tìm thấy nội dung tiến độ", { status: 404 });
  }

  const classes = await prisma.class.findMany({
    where: { courseId: course.id, teacherId: user.id },
    select: { id: true, name: true, completedAt: true },
    orderBy: [{ completedAt: "asc" }, { name: "asc" }],
  });
  const requestedClassId = new URL(request.url).searchParams.get("classId");
  const selectedClass = requestedClassId
    ? classes.find((item) => item.id === requestedClassId) ?? null
    : classes.find((item) => item.completedAt === null) ?? classes[0] ?? null;
  if (requestedClassId && !selectedClass) {
    throw new Response("Không tìm thấy lớp học", { status: 404 });
  }
  const students = selectedClass
    ? await prisma.enrollment.findMany({
        where: { courseId: course.id, classId: selectedClass.id },
        select: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { user: { name: "asc" } },
      })
    : [];
  const studentIds = students.map(({ user: student }) => student.id);
  const courseData = { id: course.id, title: course.title };

  if (params.type === "assessments") {
    const assessment = await prisma.courseAssessment.findFirst({
      where: { id: params.itemId, courseId: course.id },
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        sections: { select: { _count: { select: { questions: true } } } },
      },
    });
    if (!assessment) throw new Response("Không tìm thấy đề kiểm tra", { status: 404 });

    const attempts = studentIds.length === 0
      ? []
      : await prisma.courseAssessmentAttempt.findMany({
          where: { assessmentId: assessment.id, userId: { in: studentIds } },
          orderBy: [{ startedAt: "desc" }, { attemptNumber: "desc" }],
          select: {
            id: true,
            userId: true,
            attemptNumber: true,
            status: true,
            startedAt: true,
            submittedAt: true,
            questionSnapshot: true,
            answers: true,
            grades: true,
            totalPoints: true,
            earnedPoints: true,
            percentage: true,
            passed: true,
            pendingManualCount: true,
          },
        });
    const attemptsByStudent = new Map<string, typeof attempts>();
    for (const attempt of attempts) {
      const previous = attemptsByStudent.get(attempt.userId) ?? [];
      previous.push(attempt);
      attemptsByStudent.set(attempt.userId, previous);
    }

    return {
      user,
      course: courseData,
      requestedAttemptId,
      classes: classes.map(({ id, name }) => ({ id, name })),
      selectedClass: selectedClass ? { id: selectedClass.id, name: selectedClass.name } : null,
      item: {
        id: assessment.id,
        type: "assessments" as const,
        title: assessment.title,
        subtitle: assessment.description ?? "",
        questionCount: assessment.sections.reduce((total, section) => total + section._count.questions, 0),
        isPublished: assessment.status === "PUBLISHED",
      },
      students: students.map(({ user: student }) => {
        const studentAttempts = attemptsByStudent.get(student.id) ?? [];
        const latest = studentAttempts[0];
        return {
          ...student,
          attemptCount: studentAttempts.length,
          assessmentAttempts: studentAttempts.map((attempt) => {
            const answers = readAssessmentAnswerMap(attempt.answers);
            const grades = readAssessmentGrades(attempt.grades);
            let questionNumber = 0;
            const questions = readCourseAssessmentSnapshot(attempt.questionSnapshot).flatMap((section) =>
              section.questions.flatMap((question) => {
                questionNumber += 1;
                const answer = answers[question.id];
                if (
                  !courseAssessmentQuestionNeedsTeacherGrading(question.type, question.payload)
                  || !hasAssessmentAnswer(answer)
                ) {
                  return [];
                }
                const grade = grades[question.id];
                return [{
                  id: question.id,
                  number: questionNumber,
                  sectionTitle: section.title,
                  prompt: question.prompt,
                  answer: Array.isArray(answer) ? answer.join(" / ") : answer,
                  points: question.points,
                  rubric: question.payload.rubric,
                  score: grade?.score ?? null,
                  feedback: grade?.feedback ?? "",
                }];
              }),
            );
            return {
              id: attempt.id,
              attemptNumber: attempt.attemptNumber,
              status: attempt.status,
              pendingManualCount: attempt.pendingManualCount,
              totalPoints: attempt.totalPoints,
              earnedPoints: attempt.earnedPoints,
              percentage: attempt.percentage,
              passed: attempt.passed,
              date: (attempt.submittedAt ?? attempt.startedAt).toISOString(),
              questions,
            };
          }),
          latest: latest ? {
            status: latest.status === "IN_PROGRESS"
              ? "Đang làm"
              : latest.status === "SUBMITTED" && latest.pendingManualCount > 0
                ? "Chờ chấm"
                : latest.status === "GRADED"
                  ? "Đã chấm"
                  : latest.passed === true
                    ? "Đạt"
                    : latest.passed === false
                      ? "Chưa đạt"
                      : "Đã nộp",
            summary: latest.earnedPoints !== null && latest.totalPoints !== null
              ? `${latest.earnedPoints}/${latest.totalPoints} điểm`
              : null,
            percentage: latest.percentage,
            date: (latest.submittedAt ?? latest.startedAt).toISOString(),
          } : null,
        };
      }),
    };
  }

  if (params.type === "reviews") {
    const reviewSet = await prisma.courseReviewSet.findFirst({
      where: { id: params.itemId, courseId: course.id },
      select: {
        id: true,
        title: true,
        subtitle: true,
        _count: { select: { questions: true } },
        questions: {
          orderBy: [{ order: "asc" }, { id: "asc" }],
          select: { id: true, prompt: true, answer: true, acceptedAnswers: true },
        },
      },
    });
    if (!reviewSet) throw new Response("Không tìm thấy bộ ôn tập", { status: 404 });

    const attempts = studentIds.length === 0
      ? []
      : await prisma.courseReviewAttempt.findMany({
          where: { reviewSetId: reviewSet.id, userId: { in: studentIds } },
          orderBy: { completedAt: "desc" },
          select: {
            id: true,
            userId: true,
            answers: true,
            correctCount: true,
            totalQuestions: true,
            percentage: true,
            status: true,
            grades: true,
            gradedAt: true,
            returnedAt: true,
            completedAt: true,
          },
        });
    const attemptsByStudent = new Map<string, typeof attempts>();
    for (const attempt of attempts) {
      const previous = attemptsByStudent.get(attempt.userId) ?? [];
      previous.push(attempt);
      attemptsByStudent.set(attempt.userId, previous);
    }

    return {
      user,
      course: courseData,
      requestedAttemptId,
      classes: classes.map(({ id, name }) => ({ id, name })),
      selectedClass: selectedClass ? { id: selectedClass.id, name: selectedClass.name } : null,
      item: {
        id: reviewSet.id,
        type: "reviews" as const,
        title: reviewSet.title,
        subtitle: reviewSet.subtitle,
        questionCount: reviewSet._count.questions,
      },
      students: students.map(({ user: student }) => {
        const studentAttempts = attemptsByStudent.get(student.id) ?? [];
        const visibleAttempts = selectedClass?.completedAt
          ? studentAttempts.filter((attempt) => attempt.status === "RETURNED")
          : studentAttempts;
        const latest = visibleAttempts[0];
        return {
          ...student,
          attemptCount: visibleAttempts.length,
          reviewAttempts: visibleAttempts.map((attempt) => {
            const submittedAnswers = isRecord(attempt.answers) ? attempt.answers : {};
            const gradesByQuestion = new Map<string, Record<string, unknown>>();
            if (Array.isArray(attempt.grades)) {
              for (const grade of attempt.grades) {
                if (isRecord(grade) && typeof grade.questionId === "string") {
                  gradesByQuestion.set(grade.questionId, grade);
                }
              }
            }
            return {
              id: attempt.id,
              status: attempt.status,
              percentage: attempt.percentage,
              correctCount: attempt.correctCount,
              totalQuestions: attempt.totalQuestions,
              gradedQuestionCount: [...gradesByQuestion.values()].filter((grade) => typeof grade.correct === "boolean").length,
              gradedAt: attempt.gradedAt?.toISOString() ?? null,
              returnedAt: attempt.returnedAt?.toISOString() ?? null,
              date: attempt.completedAt.toISOString(),
              answers: reviewSet.questions.map((question) => {
                const submitted = submittedAnswers[question.id];
                const answer = typeof submitted === "string" ? submitted : "";
                const grade = gradesByQuestion.get(question.id);
                const manuallyGraded = typeof grade?.correct === "boolean";
                return {
                  questionId: question.id,
                  prompt: question.prompt,
                  answer,
                  correctAnswer: question.answer,
                  suggestedCorrect: isReviewAnswerCorrect(answer, [question.answer, ...question.acceptedAnswers]),
                  correct: manuallyGraded
                    ? grade.correct
                    : attempt.status === "RETURNED"
                      ? isReviewAnswerCorrect(answer, [question.answer, ...question.acceptedAnswers])
                      : null,
                  feedback: typeof grade?.feedback === "string" ? grade.feedback : "",
                };
              }),
            };
          }),
          latest: latest ? {
            status: latest.status === "RETURNED"
              ? "Đã trả kết quả"
              : latest.status === "GRADED"
                ? "Đã chấm · chờ trả"
                : "Chờ chấm",
            summary: latest.status === "RETURNED" ? `${latest.correctCount}/${latest.totalQuestions} câu` : null,
            percentage: latest.status === "RETURNED" ? latest.percentage : null,
            date: latest.completedAt.toISOString(),
          } : studentAttempts.length > 0 && selectedClass?.completedAt
            ? {
                status: "Không có bài đã trả kết quả",
                summary: null,
                percentage: null,
                date: null,
              }
            : null,
        };
      }),
    };
  }

  const mockExam = await prisma.mockExam.findFirst({
    where: { id: params.itemId, courseId: course.id },
    select: {
      id: true,
      title: true,
      description: true,
      isPublished: true,
      sections: { select: { _count: { select: { questions: true } } } },
    },
  });
  if (!mockExam) throw new Response("Không tìm thấy bài thi thử", { status: 404 });

  const attempts = studentIds.length === 0
    ? []
    : await prisma.mockExamAttempt.findMany({
        where: { mockExamId: mockExam.id, userId: { in: studentIds } },
        orderBy: { startedAt: "desc" },
        select: {
          userId: true,
          status: true,
          percentage: true,
          passed: true,
          startedAt: true,
          submittedAt: true,
        },
      });
  const attemptsByStudent = new Map<string, typeof attempts>();
  for (const attempt of attempts) {
    const previous = attemptsByStudent.get(attempt.userId) ?? [];
    previous.push(attempt);
    attemptsByStudent.set(attempt.userId, previous);
  }

  return {
    user,
    course: courseData,
    requestedAttemptId,
    classes: classes.map(({ id, name }) => ({ id, name })),
    selectedClass: selectedClass ? { id: selectedClass.id, name: selectedClass.name } : null,
    item: {
      id: mockExam.id,
      type: "mock-exams" as const,
      title: mockExam.title,
      subtitle: mockExam.description ?? "",
      questionCount: mockExam.sections.reduce((total, section) => total + section._count.questions, 0),
      isPublished: mockExam.isPublished,
    },
    students: students.map(({ user: student }) => {
      const studentAttempts = attemptsByStudent.get(student.id) ?? [];
      const latest = studentAttempts[0];
      return {
        ...student,
        attemptCount: studentAttempts.length,
        latest: latest ? {
          status: latest.status === "IN_PROGRESS"
            ? "Đang làm"
            : latest.passed === true
              ? "Đạt"
              : latest.passed === false
                ? "Chưa đạt"
                : "Đã nộp",
          summary: null,
          percentage: latest.percentage,
          date: latest.submittedAt?.toISOString() ?? latest.startedAt.toISOString(),
        } : null,
      };
    }),
  };
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

export default function TeacherCourseItemProgress() {
  const { user, course, classes, selectedClass, item, students, requestedAttemptId } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const isReview = item.type === "reviews";
  const isAssessment = item.type === "assessments";
  const [selectedAssessmentAttemptId, setSelectedAssessmentAttemptId] = useState<string | null>(null);
  const [submittedAssessmentAttemptId, setSubmittedAssessmentAttemptId] = useState<string | null>(null);
  const assessmentDialogRef = useRef<HTMLDialogElement>(null);
  const handledRequestedAttemptIdRef = useRef<string | null>(null);
  const selectedAssessmentStudent = selectedAssessmentAttemptId
    ? students.find((student) =>
        "assessmentAttempts" in student
        && student.assessmentAttempts.some((attempt) => attempt.id === selectedAssessmentAttemptId))
    : undefined;
  const selectedAssessmentAttempt = selectedAssessmentStudent && "assessmentAttempts" in selectedAssessmentStudent
    ? selectedAssessmentStudent.assessmentAttempts.find((attempt) => attempt.id === selectedAssessmentAttemptId)
    : undefined;
  const canGradeSelectedAssessmentAttempt = selectedAssessmentAttempt?.status === "SUBMITTED"
    && selectedAssessmentAttempt.pendingManualCount > 0;

  useEffect(() => {
    if (!isAssessment || !requestedAttemptId) {
      handledRequestedAttemptIdRef.current = null;
      return;
    }
    if (handledRequestedAttemptIdRef.current === requestedAttemptId) return;
    const attemptExists = students.some((student) =>
      "assessmentAttempts" in student
      && student.assessmentAttempts.some((attempt) => attempt.id === requestedAttemptId));
    if (!attemptExists) return;
    handledRequestedAttemptIdRef.current = requestedAttemptId;
    setSubmittedAssessmentAttemptId(null);
    setSelectedAssessmentAttemptId(requestedAttemptId);
  }, [isAssessment, requestedAttemptId, students]);

  useEffect(() => {
    const dialog = assessmentDialogRef.current;
    if (selectedAssessmentAttempt && dialog && !dialog.open) dialog.showModal();
  }, [selectedAssessmentAttempt]);

  useEffect(() => {
    if (!isAssessment || !actionData || !("success" in actionData) || !actionData.success) return;
    setSelectedAssessmentAttemptId(null);
    setSubmittedAssessmentAttemptId(null);
  }, [actionData, isAssessment]);

  const openAssessmentAttempt = (attemptId: string) => {
    setSubmittedAssessmentAttemptId(null);
    setSelectedAssessmentAttemptId(attemptId);
  };

  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-5xl space-y-6">
        <Button asChild variant="ghost" size="sm">
          <Link to={`/teacher/courses/${course.id}`}><ArrowLeft className="mr-1.5 h-4 w-4" />Quay lại danh sách bài học</Link>
        </Button>

        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {isReview ? <RotateCcw className="h-5 w-5" /> : <FileCheck2 className="h-5 w-5" />}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              {isReview ? "Ôn tập" : isAssessment ? "Đề kiểm tra" : "Bài thi thử"}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{item.title}</h1>
            {item.subtitle && <p className="mt-1 text-sm text-muted-foreground">{item.subtitle}</p>}
            <p className="mt-1 text-sm text-muted-foreground">
              {item.questionCount} câu · {selectedClass?.name ?? "Chưa chọn lớp"} · {students.length} học viên
            </p>
            {item.type !== "reviews" && !item.isPublished && (
              <p className="mt-1 text-xs font-medium text-amber-700">Đề chưa phát hành; chưa thể làm trên tài khoản học viên.</p>
            )}
          </div>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <CardTitle className="text-base">Tiến độ học viên</CardTitle>
              {classes.length > 0 && (
                <form method="get" className="flex flex-wrap items-end gap-2">
                  <label htmlFor="progress-class" className="text-sm font-medium">Lớp</label>
                  <select
                    id="progress-class"
                    name="classId"
                    defaultValue={selectedClass?.id ?? ""}
                    className="h-9 min-w-48 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {classes.map((classOption) => (
                      <option key={classOption.id} value={classOption.id}>{classOption.name}</option>
                    ))}
                  </select>
                  <Button type="submit" size="sm" variant="outline">Xem lớp</Button>
                </form>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {actionData?.error && !selectedAssessmentAttempt && (
              <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                {actionData.error}
              </p>
            )}
            {actionData && "success" in actionData && actionData.success && isAssessment && (
              <p role="status" className="mb-4 rounded-md border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                Đã lưu điểm và hoàn tất chấm bài kiểm tra.
              </p>
            )}
            {!selectedClass ? (
              <EmptyState title="Chưa có lớp phụ trách" message={`Bạn chưa có lớp nào trong khóa ${course.title}.`} />
            ) : students.length === 0 ? (
              <EmptyState title="Lớp chưa có học viên" message={`Lớp ${selectedClass.name} hiện chưa có học viên.`} />
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <table className={`w-full text-left text-sm ${isReview || isAssessment ? "min-w-[900px]" : ""}`}>
                  <thead className="bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="w-16 px-4 py-3 font-medium">STT</th>
                      <th scope="col" className="px-4 py-3 font-medium">Họ tên</th>
                      <th scope="col" className="px-4 py-3 font-medium">Tiến độ mới nhất</th>
                      <th scope="col" className="px-4 py-3 font-medium">Số lần làm</th>
                      <th scope="col" className="px-4 py-3 font-medium">Thời gian</th>
                      {(isReview || isAssessment) && (
                        <th scope="col" className="px-4 py-3 font-medium">{isAssessment ? "Bài làm / Chấm điểm" : "Bài làm"}</th>
                      )}
                      {!isReview && !isAssessment && <th scope="col" className="px-4 py-3 text-right font-medium">Lịch sử</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {students.map((student, index) => {
                      const latest = student.latest;

                      return (
                        <tr key={student.id}>
                          <td className="px-4 py-3 text-muted-foreground tabular-nums">{index + 1}</td>
                          <td className="px-4 py-3">
                            <p className="font-medium">{student.name ?? "Học viên"}</p>
                            <p className="text-xs text-muted-foreground">{student.email}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium">{latest?.status ?? "Chưa bắt đầu"}</span>
                            {latest?.summary && <span className="ml-2 text-muted-foreground">{latest.summary}</span>}
                            {latest?.percentage != null && (
                              <span className="ml-2 text-muted-foreground tabular-nums">
                                {latest.percentage}%
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 tabular-nums">{student.attemptCount}</td>
                          <td className="px-4 py-3 text-muted-foreground">{formatDate(latest?.date ?? null)}</td>
                          {isReview && "reviewAttempts" in student && (
                            <td className="px-4 py-3">
                              {student.reviewAttempts.length > 0 ? (
                                <details className="max-w-[34rem]" open={student.reviewAttempts.some((attempt) => attempt.id === requestedAttemptId)}>
                                  <summary className="w-fit cursor-pointer rounded-md px-2 py-1 font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                    Xem {student.reviewAttempts.length} lượt làm
                                  </summary>
                                  <ol className="mt-3 space-y-3">
                                    {student.reviewAttempts.map((attempt, attemptIndex) => (
                                      <li key={attempt.id} className="rounded-md border bg-background p-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <p className="font-medium">Lượt {student.reviewAttempts.length - attemptIndex}</p>
                                          <span className="text-xs text-muted-foreground">
                                            {attempt.status === "RETURNED"
                                              ? `${attempt.correctCount}/${attempt.totalQuestions} câu · ${attempt.percentage}% · Đã trả`
                                              : attempt.status === "GRADED"
                                                ? "Đã chấm · chờ trả"
                                                : attempt.gradedQuestionCount > 0
                                                  ? `Đang chấm (${attempt.gradedQuestionCount}/${attempt.totalQuestions})`
                                                  : "Chờ chấm"}
                                          </span>
                                        </div>
                                        <time className="mt-1 block text-xs text-muted-foreground" dateTime={attempt.date}>
                                          {formatDate(attempt.date)}
                                        </time>
                                        <Form method="post" className="mt-3 space-y-3">
                                          <input type="hidden" name="classId" value={selectedClass.id} />
                                          <input type="hidden" name="attemptId" value={attempt.id} />
                                          <ol className="space-y-2">
                                            {attempt.answers.map((answer, answerIndex) => (
                                              <li key={`${attempt.id}-${answerIndex}`} className="rounded bg-muted/40 p-2.5">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                  <p className="text-xs font-medium text-muted-foreground">
                                                    Câu {answerIndex + 1}
                                                    {attempt.status === "RETURNED" && (
                                                      <span className={`ml-2 ${answer.correct ? "text-emerald-700" : "text-rose-700"}`}>
                                                        {answer.correct ? "Đúng" : "Chưa đúng"}
                                                      </span>
                                                    )}
                                                  </p>
                                                  {attempt.status !== "RETURNED" && (
                                                    <select
                                                      name={`grade-${answer.questionId}`}
                                                      defaultValue={answer.correct === null ? "" : answer.correct ? "correct" : "incorrect"}
                                                      aria-label={`Chấm câu ${answerIndex + 1}`}
                                                      className="h-8 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                    >
                                                      <option value="">Chọn kết quả</option>
                                                      <option value="correct">Đúng</option>
                                                      <option value="incorrect">Chưa đúng</option>
                                                    </select>
                                                  )}
                                                </div>
                                                <p className="mt-1 whitespace-pre-wrap break-words font-medium">{answer.prompt}</p>
                                                <p className="mt-1 whitespace-pre-wrap break-words">
                                                  <span className="text-muted-foreground">Học viên: </span>
                                                  {answer.answer || <span className="italic text-muted-foreground">Bỏ trống</span>}
                                                </p>
                                                <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">
                                                  <span className="font-medium text-foreground">Đáp án tham khảo: </span>{answer.correctAnswer}
                                                </p>
                                                {attempt.status === "RETURNED" ? (
                                                  answer.feedback && (
                                                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                                                      <span className="font-medium text-foreground">Nhận xét: </span>{answer.feedback}
                                                    </p>
                                                  )
                                                ) : (
                                                  <label className="mt-2 block text-xs font-medium">
                                                    Nhận xét (không bắt buộc)
                                                    <textarea
                                                      name={`feedback-${answer.questionId}`}
                                                      defaultValue={answer.feedback}
                                                      maxLength={2000}
                                                      rows={2}
                                                      className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                    />
                                                  </label>
                                                )}
                                              </li>
                                            ))}
                                          </ol>
                                          {attempt.status !== "RETURNED" && (
                                            <div className="flex flex-wrap justify-end">
                                              <Button type="submit" name="intent" value="return-review-grades" size="sm">
                                                Trả kết quả
                                              </Button>
                                            </div>
                                          )}
                                        </Form>
                                      </li>
                                    ))}
                                  </ol>
                                </details>
                              ) : (
                                <span className="text-muted-foreground">Chưa nộp bài</span>
                              )}
                            </td>
                          )}
                          {isAssessment && "assessmentAttempts" in student && (
                            <td className="px-4 py-3">
                              {student.assessmentAttempts.length > 0 ? (
                                <details
                                  className="max-w-[38rem]"
                                  open={student.assessmentAttempts.some((attempt) => attempt.id === requestedAttemptId)}
                                >
                                  <summary className="w-fit cursor-pointer rounded-md px-2 py-1 font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                    Xem {student.assessmentAttempts.length} lượt làm
                                  </summary>
                                  <ol className="mt-3 space-y-3">
                                    {student.assessmentAttempts.map((attempt) => {
                                      const canGrade = attempt.status === "SUBMITTED" && attempt.pendingManualCount > 0;
                                      const statusLabel = attempt.status === "IN_PROGRESS"
                                        ? "Đang làm"
                                        : attempt.status === "SUBMITTED" && attempt.pendingManualCount > 0
                                          ? `Chờ chấm (${attempt.pendingManualCount} câu)`
                                          : attempt.status === "GRADED"
                                            ? "Đã chấm"
                                            : attempt.status === "SUBMITTED"
                                              ? "Đã nộp"
                                              : attempt.status;
                                      return (
                                        <li key={attempt.id} className="rounded-md border bg-background p-3">
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="font-medium">Lượt {attempt.attemptNumber}</p>
                                            <span className="text-xs text-muted-foreground">
                                              {statusLabel}
                                              {attempt.earnedPoints !== null && attempt.totalPoints !== null
                                                ? ` · ${attempt.earnedPoints}/${attempt.totalPoints} điểm`
                                                : ""}
                                              {attempt.percentage !== null ? ` · ${attempt.percentage}%` : ""}
                                            </span>
                                          </div>
                                          <time className="mt-1 block text-xs text-muted-foreground" dateTime={attempt.date}>
                                            {formatDate(attempt.date)}
                                          </time>
                                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                            <p className="text-sm text-muted-foreground">
                                              {attempt.questions.length > 0
                                                ? `${attempt.questions.length} câu trả lời`
                                                : canGrade ? "Không tìm thấy câu cần chấm" : "Không có câu trả lời cần chấm"}
                                            </p>
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant={canGrade ? "default" : "outline"}
                                              onClick={() => openAssessmentAttempt(attempt.id)}
                                            >
                                              {canGrade ? "Chấm bài" : "Xem bài"}
                                            </Button>
                                          </div>
                                        </li>
                                      );
                                    })}
                                  </ol>
                                </details>
                              ) : (
                                <span className="text-muted-foreground">Chưa làm bài</span>
                              )}
                            </td>
                          )}
                          {!isReview && !isAssessment && (
                            <td className="px-4 py-3 text-right">
                              <Button asChild size="sm" variant="outline">
                                <Link to={`/teacher/courses/${course.id}/progress/mock-exams/${item.id}/students/${student.id}`}>
                                  <Eye className="mr-1.5 h-4 w-4" />Chi tiết
                                </Link>
                              </Button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      {selectedAssessmentAttempt && selectedAssessmentStudent && selectedClass && (
        <dialog
          ref={assessmentDialogRef}
          aria-labelledby="progress-assessment-dialog-title"
          className="fixed inset-0 m-0 grid h-dvh w-screen max-h-none max-w-none place-items-center overflow-y-auto border-0 bg-transparent p-3 text-foreground backdrop:bg-black/50 [&:not([open])]:hidden"
          onClose={() => {
            setSelectedAssessmentAttemptId(null);
            setSubmittedAssessmentAttemptId(null);
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <section className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-xl">
            <header className="flex items-start justify-between gap-3 border-b p-4 sm:p-5">
              <div className="min-w-0">
                <h2 id="progress-assessment-dialog-title" className="text-lg font-semibold">Chấm đề kiểm tra</h2>
                <p className="mt-1 truncate text-sm text-muted-foreground">
                  {selectedAssessmentStudent.name ?? selectedAssessmentStudent.email} · {item.title} · Lượt {selectedAssessmentAttempt.attemptNumber}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {canGradeSelectedAssessmentAttempt ? "Đang chờ giáo viên chấm" : selectedAssessmentAttempt.status === "GRADED" ? "Đã chấm" : "Đã nộp"}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => assessmentDialogRef.current?.close()}
              >
                Đóng
              </Button>
            </header>
            <Form
              method="post"
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={() => setSubmittedAssessmentAttemptId(selectedAssessmentAttempt.id)}
            >
              {canGradeSelectedAssessmentAttempt && (
                <>
                  <input type="hidden" name="intent" value="grade-course-assessment" />
                  <input type="hidden" name="classId" value={selectedClass.id} />
                  <input type="hidden" name="attemptId" value={selectedAssessmentAttempt.id} />
                </>
              )}
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                <p className="text-sm text-muted-foreground">
                  {canGradeSelectedAssessmentAttempt
                    ? "Chấm điểm và thêm nhận xét cho từng câu trả lời."
                    : "Câu trả lời và kết quả chấm của học viên."}
                </p>
                {submittedAssessmentAttemptId === selectedAssessmentAttempt.id && actionData?.error && (
                  <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                    {actionData.error}
                  </p>
                )}
                {selectedAssessmentAttempt.questions.length > 0 ? (
                  <ol className="space-y-2">
                    {selectedAssessmentAttempt.questions.map((question) => (
                      <li key={question.id} className="rounded-md border bg-muted/30 p-3">
                        <p className="text-xs font-medium text-muted-foreground">
                          Câu {question.number} · {question.sectionTitle} · Tối đa {question.points} điểm
                        </p>
                        <p className="mt-1 whitespace-pre-wrap break-words font-medium">{question.prompt}</p>
                        <p className="mt-2 whitespace-pre-wrap break-words">
                          <span className="text-muted-foreground">Học viên: </span>
                          {question.answer || <span className="italic text-muted-foreground">Bỏ trống</span>}
                        </p>
                        {question.rubric && (
                          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                            <span className="font-medium text-foreground">Tiêu chí chấm: </span>{question.rubric}
                          </p>
                        )}
                        {canGradeSelectedAssessmentAttempt ? (
                          <div className="mt-3 grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                            <label htmlFor={`assessment-score-${selectedAssessmentAttempt.id}-${question.id}`} className="text-sm font-medium">
                              Điểm (0–{question.points})
                              <input
                                id={`assessment-score-${selectedAssessmentAttempt.id}-${question.id}`}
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
                            <label htmlFor={`assessment-feedback-${selectedAssessmentAttempt.id}-${question.id}`} className="text-sm font-medium">
                              Nhận xét (không bắt buộc)
                              <textarea
                                id={`assessment-feedback-${selectedAssessmentAttempt.id}-${question.id}`}
                                name={`feedback-${question.id}`}
                                defaultValue={question.feedback}
                                maxLength={2000}
                                rows={2}
                                className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              />
                            </label>
                          </div>
                        ) : (
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                            {question.score !== null && (
                              <p><span className="font-medium">Điểm:</span> {question.score}/{question.points}</p>
                            )}
                            {question.feedback && (
                              <p className="whitespace-pre-wrap break-words">
                                <span className="font-medium">Nhận xét:</span> {question.feedback}
                              </p>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p role="alert" className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-800 dark:text-amber-200">
                    {canGradeSelectedAssessmentAttempt
                      ? "Không tìm thấy câu trả lời cần chấm. Hãy tải lại trang."
                      : "Không có câu trả lời cần chấm thủ công."}
                  </p>
                )}
              </div>
              <footer className="flex flex-wrap justify-end gap-2 border-t bg-muted/20 p-4">
                <Button type="button" variant="outline" onClick={() => assessmentDialogRef.current?.close()}>
                  Đóng
                </Button>
                {canGradeSelectedAssessmentAttempt && (
                  <Button type="submit" disabled={selectedAssessmentAttempt.questions.length === 0}>
                    Lưu điểm và hoàn tất chấm
                  </Button>
                )}
              </footer>
            </Form>
          </section>
        </dialog>
      )}
    </AppShell>
  );
}
