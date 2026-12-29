import type { ActionFunctionArgs } from "react-router";
import { requireRole } from "~/lib/session.server";
import { requireEnrolledLesson } from "~/lib/student-course-access.server";
import {
  getHskPracticeCourse,
  getHskPracticeIndex,
  hskPracticeSaveSchema,
  hskPracticeSubmissionViewSchema,
  hskPracticeWrittenSubmitSchema,
  isHskPracticeProgressWithinLessonCount,
} from "~/lib/hsk-practice";
import { getHskPracticeTabData } from "~/lib/hsk-practice.server";
import { notifyAssignedTeacherOfPendingWork } from "~/lib/grading-notifications.server";
import { prisma } from "~/lib/prisma.server";

const MAX_REQUEST_BYTES = 262_144;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const user = await requireRole(request, ["student"]);
  const body = await request.text();
  if (new TextEncoder().encode(body).byteLength > MAX_REQUEST_BYTES) {
    return Response.json(
      { success: false, error: "Dữ liệu luyện tập HSK vượt quá dung lượng cho phép." },
      { status: 413 },
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json(
      { success: false, error: "Dữ liệu luyện tập HSK không hợp lệ." },
      { status: 400 },
    );
  }

  const parsedSubmission = hskPracticeWrittenSubmitSchema.safeParse(payload);
  const parsedProgress = parsedSubmission.success ? null : hskPracticeSaveSchema.safeParse(payload);
  if (!parsedSubmission.success && (!parsedProgress || !parsedProgress.success)) {
    return Response.json(
      { success: false, error: "Dữ liệu luyện tập HSK không hợp lệ." },
      { status: 400 },
    );
  }

  const commonPayload = parsedSubmission.success
    ? parsedSubmission.data
    : parsedProgress?.success
      ? parsedProgress.data
      : null;
  if (!commonPayload) {
    return Response.json(
      { success: false, error: "Dữ liệu luyện tập HSK không hợp lệ." },
      { status: 400 },
    );
  }

  const lesson = await requireEnrolledLesson(
    user.id,
    commonPayload.courseId,
    commonPayload.lessonId,
  );
  const lessonNumber = await prisma.lesson.count({
    where: { courseId: lesson.courseId, order: { lte: lesson.order } },
  });
  const course = getHskPracticeCourse(lesson.course.code);
  if (!course || getHskPracticeIndex(lesson.course.code, lessonNumber) === null) {
    return Response.json(
      { success: false, error: "Bài học này không có phần luyện tập HSK." },
      { status: 404 },
    );
  }

  if (parsedSubmission.success) {
    const hskPractice = await getHskPracticeTabData(
      user.id,
      user.name ?? user.email,
      lesson.course.code,
      lessonNumber - 1,
      lesson.id,
    );
    const section = hskPractice.lesson.s[parsedSubmission.data.sectionIndex];
    if (!section || section.t !== "qa") {
      return Response.json(
        { success: false, error: "Phần này không phải câu hỏi tự luận HSK." },
        { status: 400 },
      );
    }
    if (parsedSubmission.data.answers.length !== section.items.length) {
      return Response.json(
        { success: false, error: "Số câu trả lời không khớp với phần tự luận." },
        { status: 400 },
      );
    }
    const answers = parsedSubmission.data.answers.map((answer, itemIndex) => answer.trim());
    const missingAnswerIndex = answers.findIndex((answer) => !answer);
    if (missingAnswerIndex >= 0) {
      return Response.json(
        { success: false, error: `Hãy trả lời câu ${missingAnswerIndex + 1} trước khi nộp.` },
        { status: 400 },
      );
    }

    const pendingSubmissions = await prisma.translationSubmission.findMany({
      where: {
        studentId: user.id,
        lessonId: lesson.id,
        source: "HSK_PRACTICE",
        status: "SUBMITTED",
      },
      select: { id: true, answers: true },
    });
    const duplicate = pendingSubmissions.find((submission) => {
      const firstAnswer = Array.isArray(submission.answers) ? submission.answers[0] : null;
      return isRecord(firstAnswer) && firstAnswer.sectionIndex === parsedSubmission.data.sectionIndex;
    });
    if (duplicate) {
      return Response.json(
        { success: false, error: "Phần này đã được nộp và đang chờ giáo viên chấm." },
        { status: 409 },
      );
    }

    const submissionAnswers = section.items.map((item, itemIndex) => ({
      questionId: `hsk:${lesson.id}:${parsedSubmission.data.sectionIndex}:${itemIndex}`,
      prompt: item.q?.trim() || item.vi?.trim() || `Câu ${itemIndex + 1}`,
      sampleAnswer: item.m ?? "",
      acceptedAnswers: [],
      maxScore: 10,
      answer: answers[itemIndex],
      source: "HSK_PRACTICE",
      sectionIndex: parsedSubmission.data.sectionIndex,
      sectionTitle: section.h,
    }));
    const submission = await prisma.translationSubmission.create({
      data: {
        lessonId: lesson.id,
        studentId: user.id,
        source: "HSK_PRACTICE",
        answers: submissionAnswers,
        maxScore: 10,
      },
    });
    await notifyAssignedTeacherOfPendingWork({
      studentId: user.id,
      courseId: lesson.courseId,
      attemptId: submission.id,
      lessonId: lesson.id,
      kind: "HSK_PRACTICE_SUBMISSION",
      studentName: user.name ?? user.email,
      sectionTitle: `Luyện tập HSK · ${section.h}`,
      targetUrl: `/teacher?gradeTranslationId=${encodeURIComponent(submission.id)}`,
    });

    return Response.json({
      success: true,
      submission: hskPracticeSubmissionViewSchema.parse({
        id: submission.id,
        sectionIndex: parsedSubmission.data.sectionIndex,
        sectionTitle: section.h,
        status: submission.status,
        score: submission.score,
        maxScore: submission.maxScore,
        teacherComment: submission.teacherComment,
        answers: submissionAnswers,
      }),
    }, { headers: { "Cache-Control": "private, no-store" } });
  }

  if (!parsedProgress?.success) {
    return Response.json(
      { success: false, error: "Dữ liệu tiến độ luyện tập HSK không hợp lệ." },
      { status: 400 },
    );
  }
  if (!isHskPracticeProgressWithinLessonCount(parsedProgress.data.progress, course.lessonCount)) {
    return Response.json(
      { success: false, error: "Tiến độ có bài học không hợp lệ." },
      { status: 400 },
    );
  }

  const savedProgress = await prisma.hskPracticeProgress.upsert({
    where: { userId_courseCode: { userId: user.id, courseCode: lesson.course.code } },
    create: { userId: user.id, courseCode: lesson.course.code, state: parsedProgress.data.progress },
    update: { state: parsedProgress.data.progress },
    select: { updatedAt: true },
  });

  return Response.json(
    { success: true, savedAt: savedProgress.updatedAt.toISOString() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
