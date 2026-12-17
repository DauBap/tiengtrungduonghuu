import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, Outlet, useActionData, useLoaderData, useNavigation } from "react-router";
import { ArrowLeft, EyeOff, Loader2, Send } from "lucide-react";
import { CourseAssessmentTabs } from "~/components/admin/course-assessment/course-assessment-tabs";
import { AppShell } from "~/components/layout/app-shell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

type AssessmentActionData = { error?: string; success?: string };

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["admin"]);
  const assessment = await prisma.courseAssessment.findFirst({
    where: { id: params.assessmentId!, courseId: params.courseId! },
    include: { course: { select: { id: true, title: true } } },
  });
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra trong khóa học", { status: 404 });

  return {
    user,
    course: assessment.course,
    assessment: {
      id: assessment.id,
      title: assessment.title,
      status: assessment.status,
    },
  };
}

export async function action({ request, params }: ActionFunctionArgs): Promise<AssessmentActionData> {
  await requireRole(request, ["admin"]);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const assessment = await prisma.courseAssessment.findFirst({
    where: { id: params.assessmentId!, courseId: params.courseId! },
    select: { id: true },
  });
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra trong khóa học", { status: 404 });

  if (intent === "publish") {
    const [sectionCount, questionCount] = await Promise.all([
      prisma.courseAssessmentSection.count({ where: { assessmentId: assessment.id } }),
      prisma.courseAssessmentQuestion.count({ where: { section: { assessmentId: assessment.id } } }),
    ]);
    if (sectionCount === 0) return { error: "Hãy tạo ít nhất một phần trước khi phát hành." };
    if (questionCount === 0) return { error: "Hãy thêm ít nhất một câu hỏi trước khi phát hành." };

    await prisma.courseAssessment.update({
      where: { id: assessment.id },
      data: { status: "PUBLISHED" },
    });
    return { success: "Đề đã phát hành và hiện có thể được học viên mở trong khóa học." };
  }

  if (intent === "unpublish") {
    await prisma.courseAssessment.update({
      where: { id: assessment.id },
      data: { status: "DRAFT" },
    });
    return { success: "Đã thu hồi phát hành. Học viên mới sẽ không còn thấy đề này." };
  }

  return { error: "Thao tác không hợp lệ." };
}

export default function AdminCourseAssessmentLayout() {
  const { user, course, assessment } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isPublishing = navigation.state !== "idle" && ["publish", "unpublish"].includes(String(navigation.formData?.get("intent") ?? ""));
  const statusLabel = assessment.status === "PUBLISHED"
    ? "Đã phát hành"
    : assessment.status === "ARCHIVED"
      ? "Đã lưu trữ"
      : "Bản nháp";

  return (
    <AppShell user={user}>
      <div className="space-y-4">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-2">
            <Link to={`/admin/courses/${course.id}/lessons`}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Quay lại nội dung khóa học
            </Link>
          </Button>
          <p className="text-sm text-muted-foreground">Đề kiểm tra · {course.title}</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight">{assessment.title}</h1>
              <Badge variant={assessment.status === "PUBLISHED" ? "default" : "secondary"}>{statusLabel}</Badge>
            </div>
            <Form
              method="post"
              action={`/admin/courses/${course.id}/assessments/${assessment.id}`}
              onSubmit={(event) => {
                if (assessment.status === "PUBLISHED" && !window.confirm("Thu hồi phát hành đề này? Học viên sẽ không thể bắt đầu lượt làm mới.")) {
                  event.preventDefault();
                }
              }}
            >
              <input type="hidden" name="intent" value={assessment.status === "PUBLISHED" ? "unpublish" : "publish"} />
              <Button type="submit" variant={assessment.status === "PUBLISHED" ? "outline" : "default"} disabled={isPublishing}>
                {isPublishing
                  ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  : assessment.status === "PUBLISHED"
                    ? <EyeOff className="mr-1.5 h-4 w-4" />
                    : <Send className="mr-1.5 h-4 w-4" />}
                {isPublishing ? "Đang cập nhật..." : assessment.status === "PUBLISHED" ? "Thu hồi phát hành" : "Phát hành"}
              </Button>
            </Form>
          </div>
        </div>

        {actionData?.error && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {actionData.error}
          </p>
        )}
        {actionData?.success && (
          <p role="status" className="rounded-lg border border-success/30 bg-success/5 p-3 text-sm text-success">
            {actionData.success}
          </p>
        )}

        <CourseAssessmentTabs courseId={course.id} assessmentId={assessment.id} />
        <Outlet />
      </div>
    </AppShell>
  );
}
