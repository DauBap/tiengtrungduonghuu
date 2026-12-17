import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import { Layers, Plus, Trash2 } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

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
    include: { _count: { select: { questions: true } } },
  });
  return { sections };
}

export async function action({ request, params }: ActionFunctionArgs) {
  await requireRole(request, ["admin"]);
  const assessment = await findAssessment(params.courseId!, params.assessmentId!);
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra", { status: 404 });

  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const readText = (key: string) => String(form.get(key) ?? "").trim();

  if (intent === "section-create" || intent === "section-update") {
    const sectionId = readText("sectionId");
    const title = readText("title");
    const description = readText("description");
    const stimulus = readText("stimulus");
    if (!title) return { error: "Vui lòng nhập tên phần.", field: "title" };
    if (title.length > 200 || description.length > 1000 || stimulus.length > 20000) {
      return { error: "Tên, mô tả hoặc ngữ liệu vượt quá độ dài cho phép." };
    }

    if (intent === "section-create") {
      const last = await prisma.courseAssessmentSection.findFirst({
        where: { assessmentId: assessment.id },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      await prisma.courseAssessmentSection.create({
        data: {
          assessmentId: assessment.id,
          title,
          description: description || null,
          stimulus: stimulus || null,
          order: (last?.order ?? 0) + 1,
        },
      });
      return { success: "Đã thêm phần." };
    }

    const section = await prisma.courseAssessmentSection.findFirst({
      where: { id: sectionId, assessmentId: assessment.id },
      select: { id: true },
    });
    if (!section) return { error: "Không tìm thấy phần trong đề kiểm tra." };
    await prisma.courseAssessmentSection.update({
      where: { id: section.id },
      data: { title, description: description || null, stimulus: stimulus || null },
    });
    return { success: "Đã lưu phần." };
  }

  if (intent === "section-delete") {
    const sectionId = readText("sectionId");
    const section = await prisma.courseAssessmentSection.findFirst({
      where: { id: sectionId, assessmentId: assessment.id },
      select: { id: true },
    });
    if (!section) return { error: "Không tìm thấy phần trong đề kiểm tra." };
    const questionCount = await prisma.courseAssessmentQuestion.count({ where: { sectionId } });
    if (questionCount > 0) return { error: "Phần vẫn còn câu hỏi. Hãy xóa hoặc chuyển các câu trước." };
    await prisma.courseAssessmentSection.delete({ where: { id: section.id } });
    return { success: "Đã xóa phần." };
  }

  return { error: "Thao tác không hợp lệ." };
}

export default function CourseAssessmentStructure() {
  const { sections } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Cấu trúc đề</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Chia đề thành các phần. Ngữ liệu chung của một nhóm câu hỏi được đặt tại phần tương ứng.
        </p>
      </div>

      {result?.error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {result.error}
        </div>
      )}
      {result?.success && (
        <div role="status" className="rounded-lg border border-success/30 bg-success/5 p-3 text-sm text-success">
          {result.success}
        </div>
      )}

      <div className="space-y-3">
        {sections.map((section) => (
          <Card key={section.id}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{section.title}</CardTitle>
                  <CardDescription>
                    {section._count.questions} câu hỏi{section.stimulus ? " · Có ngữ liệu chung" : ""}
                  </CardDescription>
                </div>
                <Layers className="h-5 w-5 shrink-0 text-muted-foreground" />
              </div>
            </CardHeader>
            <CardContent>
              <Form method="post" className="space-y-4">
                <input type="hidden" name="intent" value="section-update" />
                <input type="hidden" name="sectionId" value={section.id} />
                <div className="space-y-2">
                  <Label htmlFor={`title-${section.id}`}>Tên phần</Label>
                  <Input id={`title-${section.id}`} name="title" defaultValue={section.title} required maxLength={200} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`description-${section.id}`}>Mô tả (không bắt buộc)</Label>
                  <Input
                    id={`description-${section.id}`}
                    name="description"
                    defaultValue={section.description ?? ""}
                    placeholder="Ví dụ: Câu 39–44"
                    maxLength={1000}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`stimulus-${section.id}`}>Ngữ liệu dùng chung (không bắt buộc)</Label>
                  <Textarea
                    id={`stimulus-${section.id}`}
                    name="stimulus"
                    rows={5}
                    defaultValue={section.stimulus ?? ""}
                    placeholder="Đoạn văn hoặc nội dung mà nhiều câu hỏi cùng sử dụng."
                    maxLength={20000}
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="outline">Lưu phần</Button>
                </div>
              </Form>
              <div className="mt-2 flex justify-end gap-2">
                {confirmDeleteId === section.id ? (
                  <>
                    <Button type="button" variant="ghost" onClick={() => setConfirmDeleteId(null)}>Hủy</Button>
                    <Form method="post">
                      <input type="hidden" name="intent" value="section-delete" />
                      <input type="hidden" name="sectionId" value={section.id} />
                      <Button type="submit" variant="destructive" disabled={section._count.questions > 0}>
                        <Trash2 className="mr-1.5 h-4 w-4" />Xác nhận xóa
                      </Button>
                    </Form>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={section._count.questions > 0}
                    onClick={() => setConfirmDeleteId(section.id)}
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" />Xóa phần
                  </Button>
                )}
              </div>
              {section._count.questions > 0 && (
                <p className="text-right text-xs text-muted-foreground">Chỉ xóa được phần chưa có câu hỏi.</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {sections.length === 0 && (
        <div className="rounded-lg border border-dashed p-6 text-center">
          <p className="font-medium">Đề chưa có phần</p>
          <p className="mt-1 text-sm text-muted-foreground">Tạo phần trước, sau đó thêm câu hỏi vào từng phần.</p>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Thêm phần</CardTitle>
        </CardHeader>
        <CardContent>
          <Form method="post" className="space-y-4">
            <input type="hidden" name="intent" value="section-create" />
            <div className="space-y-2">
              <Label htmlFor="new-title">Tên phần</Label>
              <Input id="new-title" name="title" placeholder="Ví dụ: Đọc hiểu" required maxLength={200} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-description">Mô tả (không bắt buộc)</Label>
              <Input id="new-description" name="description" placeholder="Ví dụ: Câu 39–44" maxLength={1000} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-stimulus">Ngữ liệu dùng chung (không bắt buộc)</Label>
              <Textarea
                id="new-stimulus"
                name="stimulus"
                rows={4}
                placeholder="Đoạn văn dùng chung cho các câu hỏi của phần này."
                maxLength={20000}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit"><Plus className="mr-1.5 h-4 w-4" />Thêm phần</Button>
            </div>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
