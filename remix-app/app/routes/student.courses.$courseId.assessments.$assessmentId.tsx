import { Prisma } from "@prisma/client";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { ArrowLeft, Clock3, FileCheck2, ListChecks } from "lucide-react";
import { AppShell } from "~/components/layout/app-shell";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { getCourseById, isEnrolled } from "~/lib/db.server";
import {
  createCourseAssessmentSnapshot,
  readCourseAssessmentRunSettings,
} from "~/lib/course-assessment";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

type ActionData = { error?: string };

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["student"]);
  const courseId = params.courseId!;
  const [course, enrolled] = await Promise.all([
    getCourseById(courseId),
    isEnrolled(user.id, courseId),
  ]);
  if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });
  if (!enrolled) throw new Response("Bạn không thuộc khóa học này", { status: 403 });

  const assessment = await prisma.courseAssessment.findFirst({
    where: { id: params.assessmentId!, courseId, status: "PUBLISHED" },
    select: {
      id: true,
      title: true,
      description: true,
      settings: true,
      sections: {
        select: { questions: { select: { id: true } } },
      },
    },
  });
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra đã phát hành", { status: 404 });

  const [latestAttempt, completedAttempts] = await Promise.all([
    prisma.courseAssessmentAttempt.findFirst({
      where: { assessmentId: assessment.id, userId: user.id },
      orderBy: { attemptNumber: "desc" },
      select: {
        id: true,
        attemptNumber: true,
        status: true,
        percentage: true,
        passed: true,
        pendingManualCount: true,
        showScore: true,
      },
    }),
    prisma.courseAssessmentAttempt.count({
      where: { assessmentId: assessment.id, userId: user.id, status: { in: ["SUBMITTED", "GRADED"] } },
    }),
  ]);
  const settings = readCourseAssessmentRunSettings(assessment.settings);
  const safeLatestAttempt = latestAttempt
    ? {
        ...latestAttempt,
        percentage: latestAttempt.showScore ? latestAttempt.percentage : null,
        passed: latestAttempt.showScore ? latestAttempt.passed : null,
      }
    : null;

  return {
    user,
    course: { id: course.id, title: course.title },
    assessment: {
      id: assessment.id,
      title: assessment.title,
      description: assessment.description,
      questionCount: assessment.sections.reduce((total, section) => total + section.questions.length, 0),
      sectionCount: assessment.sections.length,
      settings,
      latestAttempt: safeLatestAttempt,
      completedAttempts,
      canStart: settings.maxAttempts === 0 || completedAttempts < settings.maxAttempts,
    },
  };
}

export async function action({ request, params }: ActionFunctionArgs): Promise<ActionData | Response> {
  const user = await requireRole(request, ["student"]);
  const courseId = params.courseId!;
  const assessmentId = params.assessmentId!;
  if (!(await isEnrolled(user.id, courseId))) throw new Response("Bạn không thuộc khóa học này", { status: 403 });

  const form = await request.formData();
  if (String(form.get("intent") ?? "") !== "start") return { error: "Thao tác không hợp lệ." };

  const assessment = await prisma.courseAssessment.findFirst({
    where: { id: assessmentId, courseId, status: "PUBLISHED" },
    include: {
      sections: {
        orderBy: { order: "asc" },
        include: { questions: { orderBy: { order: "asc" } } },
      },
    },
  });
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra đã phát hành", { status: 404 });
  const settings = readCourseAssessmentRunSettings(assessment.settings);
  const questions = assessment.sections.reduce((total, section) => total + section.questions.length, 0);
  if (questions === 0) return { error: "Đề kiểm tra chưa có câu hỏi, vui lòng báo giáo viên." };

  const latestAttempt = await prisma.courseAssessmentAttempt.findFirst({
    where: { assessmentId, userId: user.id },
    orderBy: { attemptNumber: "desc" },
    select: { id: true, attemptNumber: true, status: true },
  });
  if (latestAttempt?.status === "IN_PROGRESS") {
    return redirect(`/student/courses/${courseId}/assessments/${assessmentId}/attempts/${latestAttempt.id}`);
  }

  const completedAttempts = await prisma.courseAssessmentAttempt.count({
    where: { assessmentId, userId: user.id, status: { in: ["SUBMITTED", "GRADED"] } },
  });
  if (settings.maxAttempts > 0 && completedAttempts >= settings.maxAttempts) {
    return { error: "Bạn đã sử dụng hết số lượt làm bài cho đề này." };
  }

  const snapshot = createCourseAssessmentSnapshot(assessment.sections);
  const startedAt = new Date();
  try {
    const attempt = await prisma.courseAssessmentAttempt.create({
      data: {
        assessmentId,
        userId: user.id,
        attemptNumber: (latestAttempt?.attemptNumber ?? 0) + 1,
        expiresAt: settings.durationMinutes > 0
          ? new Date(startedAt.getTime() + settings.durationMinutes * 60_000)
          : null,
        questionSnapshot: snapshot as Prisma.InputJsonValue,
        passScore: settings.passScore,
        showScore: settings.showScore,
        showAnswers: settings.showCorrectAnswers,
        showExplanations: settings.showExplanations,
        autoSubmitOnExpire: settings.autoSubmitOnExpire,
      },
      select: { id: true },
    });
    return redirect(`/student/courses/${courseId}/assessments/${assessmentId}/attempts/${attempt.id}`);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "Lượt làm vừa được tạo ở một cửa sổ khác. Hãy tải lại trang để tiếp tục." };
    }
    throw error;
  }
}

export default function StudentCourseAssessmentOverview() {
  const { user, course, assessment } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const activeAttempt = assessment.latestAttempt?.status === "IN_PROGRESS" ? assessment.latestAttempt : null;
  const latestFinishedAttempt = assessment.latestAttempt && assessment.latestAttempt.status !== "IN_PROGRESS"
    ? assessment.latestAttempt
    : null;
  const durationLabel = assessment.settings.durationMinutes > 0
    ? `${assessment.settings.durationMinutes} phút`
    : "Không giới hạn thời gian";

  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-3xl space-y-5">
        <Button asChild variant="ghost" size="sm">
          <Link to={`/student/courses/${course.id}`}><ArrowLeft className="mr-1.5 h-4 w-4" />Quay lại khóa học</Link>
        </Button>

        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">{assessment.title}</CardTitle>
            <CardDescription className="whitespace-pre-line">
              {assessment.description || "Hoàn thành đề kiểm tra và xem kết quả sau khi nộp."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex items-center gap-3 rounded-lg border p-3">
                <ListChecks className="h-5 w-5 shrink-0 text-primary" />
                <div><p className="font-semibold">{assessment.questionCount}</p><p className="text-xs text-muted-foreground">Câu hỏi · {assessment.sectionCount} phần</p></div>
              </div>
              <div className="flex items-center gap-3 rounded-lg border p-3">
                <Clock3 className="h-5 w-5 shrink-0 text-primary" />
                <div><p className="font-semibold">{durationLabel}</p><p className="text-xs text-muted-foreground">Thời gian làm bài</p></div>
              </div>
              <div className="flex items-center gap-3 rounded-lg border p-3">
                <FileCheck2 className="h-5 w-5 shrink-0 text-primary" />
                <div>
                  <p className="font-semibold">
                    {assessment.completedAttempts}{assessment.settings.maxAttempts ? ` / ${assessment.settings.maxAttempts}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">Lượt đã nộp</p>
                </div>
              </div>
            </div>

            {actionData?.error && (
              <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                {actionData.error}
              </p>
            )}

            {activeAttempt && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300/60 bg-amber-50/60 p-4 dark:bg-amber-950/20">
                <p className="text-sm">Bạn có một lượt làm chưa nộp.</p>
                <Button asChild>
                  <Link to={`/student/courses/${course.id}/assessments/${assessment.id}/attempts/${activeAttempt.id}`}>Tiếp tục làm bài</Link>
                </Button>
              </div>
            )}

            {latestFinishedAttempt && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-4">
                <div>
                  <p className="text-sm font-medium">
                    {latestFinishedAttempt.pendingManualCount > 0
                      ? `Đã nộp · ${latestFinishedAttempt.pendingManualCount} câu chờ giáo viên chấm`
                      : latestFinishedAttempt.showScore && latestFinishedAttempt.percentage !== null
                        ? `Lượt gần nhất: ${latestFinishedAttempt.percentage}% · ${latestFinishedAttempt.passed ? "Đạt" : "Chưa đạt"}`
                          : "Đã nộp đề"}
                  </p>
                </div>
                <Button asChild variant="outline">
                  <Link to={`/student/courses/${course.id}/assessments/${assessment.id}/attempts/${latestFinishedAttempt.id}`}>Xem kết quả</Link>
                </Button>
              </div>
            )}

            {!activeAttempt && assessment.questionCount === 0 && (
              <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                Đề chưa có câu hỏi. Vui lòng báo giáo viên.
              </p>
            )}

            {!activeAttempt && assessment.questionCount > 0 && assessment.canStart && (
              <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
                <p className="text-sm text-muted-foreground">
                  {assessment.settings.maxAttempts === 0
                    ? "Bạn có thể làm lại đề này."
                    : `Bạn còn ${assessment.settings.maxAttempts - assessment.completedAttempts} lượt làm.`}
                </p>
                <Form method="post">
                  <input type="hidden" name="intent" value="start" />
                  <Button type="submit">Bắt đầu làm bài</Button>
                </Form>
              </div>
            )}

            {!activeAttempt && assessment.questionCount > 0 && !assessment.canStart && (
              <p className="border-t pt-4 text-sm text-muted-foreground">
                Bạn đã sử dụng hết số lượt làm bài cho đề này.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
