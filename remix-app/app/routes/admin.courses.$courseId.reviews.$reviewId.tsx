import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { requireRole } from "~/lib/session.server";
import { prisma } from "~/lib/prisma.server";
import { parseAnswerVariants } from "~/lib/listening-answer";
import { AppShell } from "~/components/layout/app-shell";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { ArrowLeft, Save } from "lucide-react";

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["admin"]);
  const course = await prisma.course.findUnique({ where: { id: params.courseId! } });
  if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });

  const reviewSet = await prisma.courseReviewSet.findFirst({
    where: { id: params.reviewId!, courseId: course.id },
    include: { questions: { orderBy: { order: "asc" } } },
  });
  if (!reviewSet) throw new Response("Không tìm thấy bộ ôn tập", { status: 404 });

  return { user, course, reviewSet };
}

export async function action({ request, params }: ActionFunctionArgs) {
  await requireRole(request, ["admin"]);
  const form = await request.formData();
  const reviewSet = await prisma.courseReviewSet.findFirst({
    where: { id: params.reviewId!, courseId: params.courseId! },
    include: { questions: { select: { id: true, order: true } } },
  });
  if (!reviewSet) throw new Response("Không tìm thấy bộ ôn tập", { status: 404 });

  if (form.get("intent") === "add-question") {
    const direction = form.get("direction");
    const prompt = String(form.get("newQuestionPrompt") ?? "").trim();
    const answer = String(form.get("newQuestionAnswer") ?? "").trim();
    const acceptedAnswers = parseAnswerVariants(
      String(form.get("newQuestionAcceptedAnswers") ?? ""),
      answer,
    );
    const explanation = String(form.get("newQuestionExplanation") ?? "").trim() || null;

    if (direction !== "VI2ZH" && direction !== "ZH2VI") {
      return { error: "Vui lòng chọn chiều dịch hợp lệ." };
    }
    if (!prompt || !answer) {
      return { error: "Vui lòng nhập đầy đủ câu hỏi và đáp án." };
    }
    if (prompt.length > 2000 || answer.length > 1000 || explanation && explanation.length > 2000) {
      return { error: "Nội dung câu hỏi, đáp án hoặc giải thích quá dài." };
    }

    await prisma.courseReviewQuestion.create({
      data: {
        setId: reviewSet.id,
        direction,
        type: "TRANSLATION",
        prompt,
        answer,
        acceptedAnswers,
        explanation,
        order: Math.max(-1, ...reviewSet.questions.map((question) => question.order)) + 1,
      },
    });
    return redirect(`/admin/courses/${params.courseId}/reviews/${reviewSet.id}`);
  }

  const title = String(form.get("title") ?? "").trim();
  const subtitle = String(form.get("subtitle") ?? "").trim();
  if (!title || !subtitle) return { error: "Vui lòng nhập đầy đủ tên và mô tả bộ ôn tập." };

  const questionIds = new Set(reviewSet.questions.map((question) => question.id));
  const updates = reviewSet.questions.map((question) => ({
    id: question.id,
    prompt: String(form.get(`questionPrompt-${question.id}`) ?? "").trim(),
    answer: String(form.get(`questionAnswer-${question.id}`) ?? "").trim(),
    acceptedAnswers: parseAnswerVariants(
      String(form.get(`questionAcceptedAnswers-${question.id}`) ?? ""),
      String(form.get(`questionAnswer-${question.id}`) ?? "").trim(),
    ),
    explanation: String(form.get(`questionExplanation-${question.id}`) ?? "").trim() || null,
  }));
  if (updates.some((question) => !question.prompt || !question.answer)
    || updates.some((question) => !questionIds.has(question.id))) {
    return { error: "Vui lòng nhập đầy đủ câu hỏi và đáp án." };
  }

  await prisma.$transaction([
    prisma.courseReviewSet.update({ where: { id: reviewSet.id }, data: { title, subtitle } }),
    ...updates.map((question) => prisma.courseReviewQuestion.update({
      where: { id: question.id },
      data: { prompt: question.prompt, answer: question.answer, acceptedAnswers: question.acceptedAnswers, explanation: question.explanation },
    })),
  ]);

  return redirect(`/admin/courses/${params.courseId}/lessons`);
}

export default function AdminReviewEdit() {
  const { user, course, reviewSet } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  return (
    <AppShell user={user}>
      <div className="max-w-4xl space-y-6">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-2">
            <Link to={`/admin/courses/${course.id}/lessons`}><ArrowLeft className="mr-1.5 h-4 w-4" />Quay lại bài học</Link>
          </Button>
          <h1 className="text-2xl font-bold tracking-tight">Chỉnh sửa bộ ôn tập</h1>
          <p className="mt-1 text-sm text-muted-foreground">Vị trí {reviewSet.order}</p>
        </div>

        {actionData?.error && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {actionData.error}
          </div>
        )}

        <Form method="post" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Thông tin bộ ôn tập</CardTitle>
              <CardDescription>Cập nhật tên và mô tả hiển thị cho học viên.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Tên bộ ôn tập</Label>
                <Input id="title" name="title" defaultValue={reviewSet.title} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="subtitle">Mô tả</Label>
                <Textarea id="subtitle" name="subtitle" defaultValue={reviewSet.subtitle} rows={2} required />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Danh sách câu hỏi ({reviewSet.questions.length})</CardTitle>
              <CardDescription>Chỉnh sửa câu hỏi, đáp án và phần giải thích.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {reviewSet.questions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Bộ ôn tập này chưa có câu hỏi.</p>
              ) : reviewSet.questions.map((question, index) => (
                <div key={question.id} className="space-y-3 rounded-lg border p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium">Câu {index + 1}</p>
                    <span className="text-xs text-muted-foreground">
                      {question.direction === "VI2ZH" ? "Việt → Trung" : "Trung → Việt"} · {question.type === "REORDER" ? "Sắp xếp" : "Dịch"}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`questionPrompt-${question.id}`}>Câu hỏi</Label>
                    <Textarea id={`questionPrompt-${question.id}`} name={`questionPrompt-${question.id}`} defaultValue={question.prompt} rows={2} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`questionAnswer-${question.id}`}>Đáp án</Label>
                    <Input id={`questionAnswer-${question.id}`} name={`questionAnswer-${question.id}`} defaultValue={question.answer} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`questionAcceptedAnswers-${question.id}`}>Đáp án khác được chấp nhận <span className="text-xs font-normal text-muted-foreground">(mỗi đáp án một dòng)</span></Label>
                    <Textarea id={`questionAcceptedAnswers-${question.id}`} name={`questionAcceptedAnswers-${question.id}`}
                      defaultValue={question.acceptedAnswers.join("\n")} rows={2} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`questionExplanation-${question.id}`}>Giải thích (tùy chọn)</Label>
                    <Textarea id={`questionExplanation-${question.id}`} name={`questionExplanation-${question.id}`} defaultValue={question.explanation ?? ""} rows={2} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="flex justify-end gap-2">
            <Button asChild variant="outline"><Link to={`/admin/courses/${course.id}/lessons`}>Hủy</Link></Button>
            <Button type="submit" disabled={isSubmitting}>
              <Save className="mr-1.5 h-4 w-4" />{isSubmitting ? "Đang lưu..." : "Lưu bộ ôn tập"}
            </Button>
          </div>
        </Form>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Thêm câu hỏi</CardTitle>
            <CardDescription>Tạo câu hỏi dịch mới trong bộ ôn tập này.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form method="post" className="space-y-4">
              <input type="hidden" name="intent" value="add-question" />
              <div className="space-y-2">
                <Label htmlFor="new-question-direction">Chiều dịch</Label>
                <select
                  id="new-question-direction"
                  name="direction"
                  defaultValue="VI2ZH"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="VI2ZH">Việt → Trung</option>
                  <option value="ZH2VI">Trung → Việt</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-question-prompt">Câu hỏi</Label>
                <Textarea id="new-question-prompt" name="newQuestionPrompt" rows={2} maxLength={2000} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-question-answer">Đáp án</Label>
                <Input id="new-question-answer" name="newQuestionAnswer" maxLength={1000} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-question-accepted-answers">
                  Đáp án khác được chấp nhận <span className="text-xs font-normal text-muted-foreground">(mỗi đáp án một dòng)</span>
                </Label>
                <Textarea id="new-question-accepted-answers" name="newQuestionAcceptedAnswers" rows={2} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-question-explanation">Giải thích (tùy chọn)</Label>
                <Textarea id="new-question-explanation" name="newQuestionExplanation" rows={2} maxLength={2000} />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={isSubmitting}>
                  <Save className="mr-1.5 h-4 w-4" />{isSubmitting ? "Đang thêm..." : "Thêm câu hỏi"}
                </Button>
              </div>
            </Form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
