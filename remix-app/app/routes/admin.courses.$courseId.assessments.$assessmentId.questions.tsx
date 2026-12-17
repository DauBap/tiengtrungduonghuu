import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import type { CourseAssessmentQuestionType } from "@prisma/client";
import { Form, useActionData, useLoaderData } from "react-router";
import { ListChecks, Plus, Trash2 } from "lucide-react";
import { CourseAssessmentQuestionForm } from "~/components/admin/course-assessment/course-assessment-question-form";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { prisma } from "~/lib/prisma.server";
import {
  COURSE_ASSESSMENT_QUESTION_META,
  courseAssessmentQuestionNeedsTeacherGrading,
  parseCourseAssessmentQuestionForm,
} from "~/lib/course-assessment";
import { requireRole } from "~/lib/session.server";
import type { Prisma } from "@prisma/client";

async function findAssessment(courseId: string, assessmentId: string) {
  return prisma.courseAssessment.findFirst({
    where: { id: assessmentId, courseId },
    select: { id: true },
  });
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireRole(request, ["admin"]);
  const assessment = await findAssessment(params.courseId!, params.assessmentId!);
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra", { status: 404 });

  const sections = await prisma.courseAssessmentSection.findMany({
    where: { assessmentId: assessment.id },
    orderBy: { order: "asc" },
    include: { questions: { orderBy: { order: "asc" } } },
  });
  return { sections };
}

export async function action({ request, params }: ActionFunctionArgs) {
  await requireRole(request, ["admin"]);
  const assessment = await findAssessment(params.courseId!, params.assessmentId!);
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra", { status: 404 });

  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  if (intent === "question-create" || intent === "question-update") {
    const sectionId = String(form.get("sectionId") ?? "");
    const section = await prisma.courseAssessmentSection.findFirst({
      where: { id: sectionId, assessmentId: assessment.id },
      select: { id: true },
    });
    if (!section) return { error: "Hãy chọn một phần thuộc đề kiểm tra này.", field: "sectionId" };

    const parsed = parseCourseAssessmentQuestionForm(form);
    if (!parsed.ok) return { error: parsed.error, field: parsed.field };

    if (intent === "question-create") {
      const last = await prisma.courseAssessmentQuestion.findFirst({
        where: { sectionId: section.id },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      await prisma.courseAssessmentQuestion.create({
        data: {
          sectionId: section.id,
          type: parsed.data.type,
          prompt: parsed.data.prompt,
          explanation: parsed.data.explanation,
          points: parsed.data.points,
          payload: parsed.data.payload as Prisma.InputJsonValue,
          order: (last?.order ?? 0) + 1,
        },
      });
      return { success: true };
    }

    const questionId = String(form.get("questionId") ?? "");
    const question = await prisma.courseAssessmentQuestion.findFirst({
      where: { id: questionId, section: { assessmentId: assessment.id } },
      select: { id: true, sectionId: true, order: true },
    });
    if (!question) return { error: "Không tìm thấy câu hỏi trong đề kiểm tra này." };
    let order = question.order;
    if (question.sectionId !== section.id) {
      const last = await prisma.courseAssessmentQuestion.findFirst({
        where: { sectionId: section.id },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      order = (last?.order ?? 0) + 1;
    }
    await prisma.courseAssessmentQuestion.update({
      where: { id: question.id },
      data: {
        sectionId: section.id,
        type: parsed.data.type,
        prompt: parsed.data.prompt,
        explanation: parsed.data.explanation,
        points: parsed.data.points,
        payload: parsed.data.payload as Prisma.InputJsonValue,
        order,
      },
    });
    return { success: true };
  }

  if (intent === "question-remove") {
    const questionId = String(form.get("questionId") ?? "");
    const removed = await prisma.courseAssessmentQuestion.deleteMany({
      where: { id: questionId, section: { assessmentId: assessment.id } },
    });
    if (removed.count === 0) return { error: "Không tìm thấy câu hỏi trong đề kiểm tra này." };
    return { success: true };
  }

  return { error: "Thao tác không hợp lệ." };
}

export default function CourseAssessmentQuestions() {
  const { sections } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [editingQuestion, setEditingQuestion] = useState<{
    id: string;
    sectionId: string;
    type: CourseAssessmentQuestionType;
    prompt: string;
    explanation: string | null;
    points: number;
    payload: unknown;
  } | null>(null);
  const [creatingInSection, setCreatingInSection] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Câu hỏi trong đề</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Câu hỏi, đáp án và chấm điểm được lưu riêng trong đề kiểm tra này.
        </p>
      </div>

      {result?.error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {result.error}
        </div>
      )}
      {result?.success && (
        <div role="status" className="rounded-lg border border-success/30 bg-success/5 p-3 text-sm text-success">
          Đã lưu câu hỏi.
        </div>
      )}

      {sections.length === 0 ? (
        <div className="rounded-lg border border-dashed p-6 text-center">
          <ListChecks className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="font-medium">Cần tạo phần trước</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Vào tab Cấu trúc để thêm phần, sau đó quay lại thêm câu hỏi.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section) => (
            <Card key={section.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{section.title}</CardTitle>
                    <CardDescription>
                      {section.questions.length} câu · {section.stimulus ? "Có ngữ liệu dùng chung" : "Chưa có ngữ liệu dùng chung"}
                    </CardDescription>
                  </div>
                  <Button size="sm" onClick={() => setCreatingInSection(section.id)}>
                    <Plus className="mr-1.5 h-4 w-4" />Thêm câu
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {section.stimulus && (
                  <div className="mb-4 rounded-md bg-muted/40 p-3">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Ngữ liệu dùng chung</p>
                    <p className="whitespace-pre-wrap text-sm">{section.stimulus}</p>
                  </div>
                )}
                {section.questions.length === 0 ? (
                  <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    Phần này chưa có câu hỏi.
                  </p>
                ) : (
                  <ol className="divide-y">
                    {section.questions.map((question, index) => {
                      const manual = courseAssessmentQuestionNeedsTeacherGrading(question.type, question.payload);
                      return (
                        <li key={question.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                          <span className="w-7 shrink-0 pt-0.5 text-sm tabular-nums text-muted-foreground">
                            {index + 1}.
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-3 text-sm font-medium">{question.prompt}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <Badge variant="outline" className="text-[10px] font-normal">
                                {COURSE_ASSESSMENT_QUESTION_META[question.type].label}
                              </Badge>
                              <Badge variant="secondary" className="text-[10px] font-normal">
                                {manual ? "Giáo viên chấm" : "App tự chấm"}
                              </Badge>
                              <span className="text-xs text-muted-foreground">{question.points} điểm</span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditingQuestion({ ...question, sectionId: section.id })}
                            >
                              Sửa
                            </Button>
                            <Form
                              method="post"
                              onSubmit={(event) => {
                                if (!window.confirm("Xóa câu hỏi này khỏi đề kiểm tra?")) event.preventDefault();
                              }}
                            >
                              <input type="hidden" name="intent" value="question-remove" />
                              <input type="hidden" name="questionId" value={question.id} />
                              <Button
                                type="submit"
                                variant="ghost"
                                size="icon"
                                title="Xóa câu hỏi"
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </Form>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {(creatingInSection || editingQuestion) && (
        <CourseAssessmentQuestionForm
          question={editingQuestion}
          sections={sections.map(({ id, title }) => ({ id, title }))}
          defaultSectionId={creatingInSection ?? editingQuestion?.sectionId}
          onClose={() => {
            setCreatingInSection(null);
            setEditingQuestion(null);
          }}
        />
      )}
    </div>
  );
}
