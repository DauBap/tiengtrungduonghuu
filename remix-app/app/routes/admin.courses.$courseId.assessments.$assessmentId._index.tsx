import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { Layers, ListChecks } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireRole(request, ["admin"]);
  const assessment = await prisma.courseAssessment.findFirst({
    where: { id: params.assessmentId!, courseId: params.courseId! },
    select: {
      id: true,
      description: true,
      sections: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          title: true,
          _count: { select: { questions: true } },
        },
      },
    },
  });
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra trong khóa học", { status: 404 });

  return {
    courseId: params.courseId!,
    assessmentId: params.assessmentId!,
    assessment,
    questionCount: assessment.sections.reduce((total, section) => total + section._count.questions, 0),
  };
}

export default function CourseAssessmentOverview() {
  const { courseId, assessmentId, assessment, questionCount } = useLoaderData<typeof loader>();
  const basePath = `/admin/courses/${courseId}/assessments/${assessmentId}`;

  return (
    <div className="space-y-5">
      {assessment.description && <p className="max-w-3xl text-sm text-muted-foreground">{assessment.description}</p>}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nội dung đề kiểm tra</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {assessment.sections.length === 0 ? (
            <div className="rounded-md border border-dashed p-5">
              <p className="font-medium">Đề chưa có phần nào</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tạo cấu trúc đề trước, sau đó thêm câu hỏi vào từng phần.
              </p>
              <Button asChild size="sm" className="mt-3">
                <Link to={`${basePath}/structure`}><Layers className="mr-1.5 h-4 w-4" />Tạo cấu trúc</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-4 text-sm">
                <span>{assessment.sections.length} phần</span>
                <span>{questionCount} câu hỏi</span>
              </div>
              <ol className="divide-y">
                {assessment.sections.map((section, index) => (
                  <li key={section.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="mr-2 text-muted-foreground">{index + 1}.</span>
                      <span className="font-medium">{section.title}</span>
                    </span>
                    <span className="shrink-0 text-sm text-muted-foreground">{section._count.questions} câu</span>
                  </li>
                ))}
              </ol>
              <Button asChild variant="outline" size="sm">
                <Link to={`${basePath}/questions`}><ListChecks className="mr-1.5 h-4 w-4" />Soạn câu hỏi</Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
