import { useCallback, useEffect, useState } from "react";
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useLoaderData, useFetcher, Link, redirect } from "react-router";
import { requireRole } from "~/lib/session.server";
import { getCourseById, getLessonsForAdmin } from "~/lib/db.server";
import { prisma } from "~/lib/prisma.server";
import { AppShell } from "~/components/layout/app-shell";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { EmptyState } from "~/components/common/empty-state";
import { Overlay } from "~/components/common/overlay";
import { CourseDocumentsModal } from "~/components/courses/course-documents-modal";
import { createCourseDocumentOfficeViewerUrl } from "~/lib/course-document-office-viewer.server";
import { ArrowLeft, Plus, Pencil, Trash2, X, BookOpen, Loader2, Settings2, ClipboardCheck, GripVertical, FileCheck2, TriangleAlert, FolderOpen } from "lucide-react";

type LessonRow = {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  _count: { content: number; learningBlocks: number };
};
type ReviewRow = {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  _count: { questions: number };
};
type CourseExamRow = {
  id: string;
  order: number;
  title: string;
  description: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
};
type MockExamRow = {
  id: string;
  title: string;
  description: string | null;
  isPublished: boolean;
  sectionCount: number;
  questionCount: number;
  _count: { attempts: number };
};
type CourseItem =
  | { kind: "lesson"; data: LessonRow }
  | { kind: "review"; data: ReviewRow }
  | { kind: "exam"; data: CourseExamRow };
type DeleteConfirmation =
  | { kind: "mock-exam"; exam: MockExamRow }
  | { kind: "review"; review: ReviewRow }
  | { kind: "course-exam"; exam: CourseExamRow }
  | null;
type ModalMode = "create" | "edit" | "delete" | null;

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["admin"]);
  const course = await getCourseById(params.courseId!);
  if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });
  const lessons = await getLessonsForAdmin(course.id);
  const [reviewSets, mockExams, courseExams, documents] = await Promise.all([
    prisma.courseReviewSet.findMany({
      where: { courseId: course.id },
      include: { _count: { select: { questions: true } } },
      orderBy: { order: "asc" },
    }),
    prisma.mockExam.findMany({
      where: { courseId: course.id },
      orderBy: { createdAt: "asc" },
      include: {
        sections: { include: { _count: { select: { questions: true } } } },
        _count: { select: { attempts: true } },
      },
    }),
    prisma.courseAssessment.findMany({
      where: { courseId: course.id },
      orderBy: { order: "asc" },
      select: { id: true, order: true, title: true, description: true, status: true },
    }),
    prisma.courseDocument.findMany({
      where: { courseId: course.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, fileName: true, fileSize: true, mimeType: true, createdAt: true },
    }),
  ]);
  return {
    user,
    course,
    lessons,
    reviewSets,
    courseExams,
    mockExams: mockExams.map((exam) => ({
      ...exam,
      sectionCount: exam.sections.length,
      questionCount: exam.sections.reduce((count, section) => count + section._count.questions, 0),
      sections: undefined,
    })),
    documents: documents.map((document) => ({
      ...document,
      fileSize: Number(document.fileSize),
      officeViewerUrl: createCourseDocumentOfficeViewerUrl(
        request.url,
        course.id,
        document.id,
        document.mimeType,
        document.fileName,
      ),
    })),
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const user = await requireRole(request, ["admin"]);
  const courseId = params.courseId!;
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "create-mock-exam") {
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    if (!title) return { error: "Vui lòng nhập tên bài thi thử", field: "title" };

    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });

    const mockExam = await prisma.mockExam.create({
      data: { courseId, createdById: user.id, title, description: description || null },
      select: { id: true },
    });
    return redirect(`/admin/courses/${courseId}/mock-exams/${mockExam.id}`);
  }

  if (intent === "create-review") {
    const title = String(form.get("title") ?? "").trim();
    const subtitle = String(form.get("subtitle") ?? "").trim();
    if (!title || !subtitle) {
      return { error: "Vui lòng nhập tên và mô tả bộ ôn tập." };
    }
    if (title.length > 200 || subtitle.length > 1000 || title.includes("\u0000") || subtitle.includes("\u0000")) {
      return { error: "Tên hoặc mô tả bộ ôn tập không hợp lệ." };
    }

    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
    if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });

    const [lastLesson, lastReview, lastExam] = await Promise.all([
      prisma.lesson.findFirst({ where: { courseId }, orderBy: { order: "desc" }, select: { order: true } }),
      prisma.courseReviewSet.findFirst({ where: { courseId }, orderBy: { order: "desc" }, select: { order: true } }),
      prisma.courseAssessment.findFirst({ where: { courseId }, orderBy: { order: "desc" }, select: { order: true } }),
    ]);
    const reviewSet = await prisma.courseReviewSet.create({
      data: {
        courseId,
        title,
        subtitle,
        order: Math.max(lastLesson?.order ?? 0, lastReview?.order ?? 0, lastExam?.order ?? 0) + 1,
      },
      select: { id: true },
    });
    return redirect(`/admin/courses/${courseId}/reviews/${reviewSet.id}`);
  }

  if (intent === "create-course-exam") {
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const order = Number(String(form.get("order") ?? "").trim());
    if (!title) return { error: "Vui lòng nhập tên đề kiểm tra.", field: "title" };
    if (title.length > 200 || description.length > 2000 || title.includes("\u0000") || description.includes("\u0000")) {
      return { error: "Tên đề hoặc mô tả không hợp lệ." };
    }
    if (!Number.isInteger(order) || order < 1) {
      return { error: "Vị trí phải là số nguyên từ 1 trở lên.", field: "order" };
    }

    const result = await prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({ where: { id: courseId }, select: { id: true } });
      if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });

      const [lessons, reviewSets, exams] = await Promise.all([
        tx.lesson.findMany({ where: { courseId }, select: { id: true, order: true } }),
        tx.courseReviewSet.findMany({ where: { courseId }, select: { id: true, order: true } }),
        tx.courseAssessment.findMany({ where: { courseId }, select: { id: true, order: true } }),
      ]);
      const items = [
        ...lessons.map((item) => ({ ...item, kind: "lesson" as const })),
        ...reviewSets.map((item) => ({ ...item, kind: "review" as const })),
        ...exams.map((item) => ({ ...item, kind: "exam" as const })),
      ].sort((a, b) => a.order - b.order);
      if (order > items.length + 1) {
        return { error: `Vị trí phải từ 1 đến ${items.length + 1}.` };
      }

      const exam = await tx.courseAssessment.create({
        data: {
          title,
          description: description || null,
          courseId,
          createdById: user.id,
          status: "DRAFT",
          order,
        },
        select: { id: true },
      });

      items.splice(order - 1, 0, { id: exam.id, order, kind: "exam" });
      await Promise.all(items.map((item, index) => {
        const nextOrder = index + 1;
        if (item.kind === "lesson") return tx.lesson.update({ where: { id: item.id }, data: { order: nextOrder } });
        if (item.kind === "review") return tx.courseReviewSet.update({ where: { id: item.id }, data: { order: nextOrder } });
        return tx.courseAssessment.update({ where: { id: item.id }, data: { order: nextOrder } });
      }));

      return { examId: exam.id };
    });
    if ("error" in result) return result;
    return { success: true };
  }

  if (intent === "edit-course-exam") {
    const examId = String(form.get("examId") ?? "");
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const order = Number(String(form.get("order") ?? "").trim());
    if (!title) return { error: "Vui lòng nhập tên đề kiểm tra.", field: "title" };
    if (title.length > 200 || description.length > 2000 || title.includes("\u0000") || description.includes("\u0000")) {
      return { error: "Tên đề hoặc mô tả không hợp lệ." };
    }
    if (!Number.isInteger(order) || order < 1) {
      return { error: "Vị trí phải là số nguyên từ 1 trở lên.", field: "order" };
    }

    return prisma.$transaction(async (tx) => {
      const exam = await tx.courseAssessment.findFirst({
        where: { id: examId, courseId },
        select: { id: true },
      });
      if (!exam) return { error: "Không tìm thấy đề kiểm tra.", examId };

      const [lessons, reviewSets, exams] = await Promise.all([
        tx.lesson.findMany({ where: { courseId }, select: { id: true, order: true } }),
        tx.courseReviewSet.findMany({ where: { courseId }, select: { id: true, order: true } }),
        tx.courseAssessment.findMany({ where: { courseId }, select: { id: true, order: true } }),
      ]);
      const items = [
        ...lessons.map((item) => ({ ...item, kind: "lesson" as const })),
        ...reviewSets.map((item) => ({ ...item, kind: "review" as const })),
        ...exams.map((item) => ({ ...item, kind: "exam" as const })),
      ].sort((a, b) => a.order - b.order);
      if (order > items.length) {
        return { error: `Vị trí phải từ 1 đến ${items.length}.`, field: "order" };
      }

      const currentIndex = items.findIndex((item) => item.kind === "exam" && item.id === exam.id);
      if (currentIndex < 0) return { error: "Không tìm thấy đề kiểm tra.", examId };
      const [updatedItem] = items.splice(currentIndex, 1);
      items.splice(order - 1, 0, updatedItem);

      await tx.courseAssessment.update({
        where: { id: exam.id },
        data: { title, description: description || null },
      });
      await Promise.all(items.map((item, index) => {
        const nextOrder = index + 1;
        if (item.kind === "lesson") return tx.lesson.update({ where: { id: item.id }, data: { order: nextOrder } });
        if (item.kind === "review") return tx.courseReviewSet.update({ where: { id: item.id }, data: { order: nextOrder } });
        return tx.courseAssessment.update({ where: { id: item.id }, data: { order: nextOrder } });
      }));
      return { success: true };
    });
  }

  if (intent === "delete-course-exam") {
    const examId = String(form.get("examId") ?? "");
    return prisma.$transaction(async (tx) => {
      const exam = await tx.courseAssessment.findFirst({
        where: { id: examId, courseId },
        select: { id: true },
      });
      if (!exam) return { error: "Không tìm thấy đề kiểm tra.", examId };
      const attemptCount = await tx.courseAssessmentAttempt.count({ where: { assessmentId: exam.id } });
      if (attemptCount > 0) {
        return { error: "Đề đã có lượt làm của học viên nên không thể xóa.", examId };
      }
      await tx.courseAssessment.delete({ where: { id: exam.id } });

      const [lessons, reviewSets, exams] = await Promise.all([
        tx.lesson.findMany({ where: { courseId }, select: { id: true, order: true } }),
        tx.courseReviewSet.findMany({ where: { courseId }, select: { id: true, order: true } }),
        tx.courseAssessment.findMany({ where: { courseId }, select: { id: true, order: true } }),
      ]);
      const items = [
        ...lessons.map((item) => ({ ...item, kind: "lesson" as const })),
        ...reviewSets.map((item) => ({ ...item, kind: "review" as const })),
        ...exams.map((item) => ({ ...item, kind: "exam" as const })),
      ].sort((a, b) => a.order - b.order);
      await Promise.all(items.map((item, index) => {
        const nextOrder = index + 1;
        if (item.kind === "lesson") return tx.lesson.update({ where: { id: item.id }, data: { order: nextOrder } });
        if (item.kind === "review") return tx.courseReviewSet.update({ where: { id: item.id }, data: { order: nextOrder } });
        return tx.courseAssessment.update({ where: { id: item.id }, data: { order: nextOrder } });
      }));
      return { success: true, deletedCourseExamId: exam.id };
    });
  }

  if (intent === "edit-mock-exam") {
    const mockExamId = String(form.get("mockExamId") ?? "");
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    if (!title) return { error: "Vui lòng nhập tên bài thi thử", field: "title" };

    const mockExam = await prisma.mockExam.findFirst({ where: { id: mockExamId, courseId }, select: { id: true } });
    if (!mockExam) return { error: "Không tìm thấy bài thi thử" };

    await prisma.mockExam.update({
      where: { id: mockExam.id },
      data: { title, description: description || null },
    });
    return { success: true };
  }

  if (intent === "delete-mock-exam") {
    const mockExamId = String(form.get("mockExamId") ?? "");
    const mockExam = await prisma.mockExam.findFirst({ where: { id: mockExamId, courseId }, select: { id: true } });
    if (!mockExam) return { error: "Không tìm thấy bài thi thử", mockExamId };
    await prisma.mockExam.delete({ where: { id: mockExam.id } });
    return { success: true, deletedMockExamId: mockExam.id };
  }

  if (intent === "create" || intent === "edit") {
    const title = String(form.get("title") ?? "").trim();
    const subtitle = String(form.get("subtitle") ?? "").trim();
    const orderRaw = String(form.get("order") ?? "").trim();

    if (!title) return { error: "Vui lòng nhập tên bài học", field: "title" };
    if (!subtitle) return { error: "Vui lòng nhập phụ đề (câu tiếng Trung tiêu biểu)", field: "subtitle" };
    const order = Number(orderRaw);
    if (!Number.isInteger(order) || order < 1) return { error: "Thứ tự phải là số nguyên từ 1 trở lên", field: "order" };

    const lessonId = intent === "edit" ? String(form.get("lessonId")) : null;
    const clash = await prisma.lesson.findFirst({
      where: { courseId, order, ...(lessonId ? { id: { not: lessonId } } : {}) },
      select: { id: true },
    });
    if (clash) return { error: `Đã có bài học ở thứ tự ${order}`, field: "order" };

    if (lessonId) {
      await prisma.lesson.update({ where: { id: lessonId }, data: { title, subtitle, order } });
    } else {
      await prisma.lesson.create({ data: { courseId, title, subtitle, order } });
    }
    return { success: true };
  }

  if (intent === "delete") {
    // Cascade xóa luôn vocab, block, tiến độ của bài này
    await prisma.lesson.delete({ where: { id: String(form.get("lessonId")) } });
    return { success: true };
  }

  if (intent === "delete-review") {
    const reviewId = String(form.get("reviewId") ?? "");
    const reviewSet = await prisma.courseReviewSet.findFirst({ where: { id: reviewId, courseId }, select: { id: true } });
    if (!reviewSet) return { error: "Không tìm thấy bộ ôn tập", reviewId };
    await prisma.courseReviewSet.delete({ where: { id: reviewSet.id } });
    return { success: true, deletedReviewId: reviewSet.id };
  }

  if (intent === "move") {
    const itemId = String(form.get("itemId"));
    const itemType = String(form.get("itemType"));
    const direction = String(form.get("direction"));
    if (!["lesson", "review", "exam"].includes(itemType)) return { error: "Loại mục không hợp lệ." };
    const current = itemType === "review"
      ? await prisma.courseReviewSet.findFirst({ where: { id: itemId, courseId }, select: { id: true, order: true } })
      : itemType === "exam"
        ? await prisma.courseAssessment.findFirst({ where: { id: itemId, courseId }, select: { id: true, order: true } })
        : await prisma.lesson.findFirst({ where: { id: itemId, courseId }, select: { id: true, order: true } });
    if (!current) return { error: "Không tìm thấy mục trong khóa học." };

    const [lessons, reviewSets, exams] = await Promise.all([
      prisma.lesson.findMany({ where: { courseId }, select: { id: true, order: true } }),
      prisma.courseReviewSet.findMany({ where: { courseId }, select: { id: true, order: true } }),
      prisma.courseAssessment.findMany({ where: { courseId }, select: { id: true, order: true } }),
    ]);
    const items = [
      ...lessons.map((item) => ({ ...item, itemType: "lesson" as const })),
      ...reviewSets.map((item) => ({ ...item, itemType: "review" as const })),
      ...exams.map((item) => ({ ...item, itemType: "exam" as const })),
    ].sort((a, b) => a.order - b.order);
    const currentIndex = items.findIndex((item) => item.itemType === itemType && item.id === itemId);
    const neighbour = items[currentIndex + (direction === "up" ? -1 : 1)];
    if (!neighbour) return { success: true };

    // Đánh lại toàn bộ thứ tự sau khi đổi vị trí để lesson và review không trùng số.
    const updateOrder = (type: "lesson" | "review" | "exam", id: string, order: number) =>
      type === "review"
        ? prisma.courseReviewSet.update({ where: { id }, data: { order } })
        : type === "exam"
          ? prisma.courseAssessment.update({ where: { id }, data: { order } })
          : prisma.lesson.update({ where: { id }, data: { order } });
    const reordered = [...items];
    const neighbourIndex = reordered.findIndex((item) => item.id === neighbour.id && item.itemType === neighbour.itemType);
    [reordered[currentIndex], reordered[neighbourIndex]] = [reordered[neighbourIndex], reordered[currentIndex]];
    await prisma.$transaction(
      reordered.map((item, index) => updateOrder(item.itemType, item.id, index + 1))
    );
    return { success: true };
  }

  if (intent === "reorder") {
    let orderedItems: { id: string; itemType: "lesson" | "review" | "exam" }[];
    try {
      orderedItems = JSON.parse(String(form.get("items") ?? "[]"));
    } catch {
      return { error: "Thứ tự không hợp lệ" };
    }

    if (!Array.isArray(orderedItems) || orderedItems.some((item) =>
      !item || typeof item.id !== "string" || !["lesson", "review", "exam"].includes(item.itemType)
    )) return { error: "Thứ tự không hợp lệ" };

    const existingIds = new Set<string>();
    const [lessons, reviewSets, exams] = await Promise.all([
      prisma.lesson.findMany({ where: { courseId }, select: { id: true } }),
      prisma.courseReviewSet.findMany({ where: { courseId }, select: { id: true } }),
      prisma.courseAssessment.findMany({ where: { courseId }, select: { id: true } }),
    ]);
    lessons.forEach((item) => existingIds.add(`lesson:${item.id}`));
    reviewSets.forEach((item) => existingIds.add(`review:${item.id}`));
    exams.forEach((item) => existingIds.add(`exam:${item.id}`));

    const submittedKeys = orderedItems.map((item) => `${item.itemType}:${item.id}`);
    if (submittedKeys.length !== existingIds.size || new Set(submittedKeys).size !== submittedKeys.length
      || submittedKeys.some((key) => !existingIds.has(key))) {
      return { error: "Danh sách sắp xếp không hợp lệ" };
    }

    const updateOrder = (type: "lesson" | "review" | "exam", id: string, order: number) =>
      type === "review"
        ? prisma.courseReviewSet.update({ where: { id }, data: { order } })
        : type === "exam"
          ? prisma.courseAssessment.update({ where: { id }, data: { order } })
          : prisma.lesson.update({ where: { id }, data: { order } });
    await prisma.$transaction(orderedItems.map((item, index) => updateOrder(item.itemType, item.id, index + 1)));
    return { success: true };
  }

  return null;
}

function LessonModal({
  mode, lesson, nextOrder, onClose,
}: { mode: ModalMode; lesson: LessonRow | null; nextOrder: number; onClose: () => void }) {
  const fetcher = useFetcher<{ error?: string; field?: string; success?: boolean }>();
  const isLoading = fetcher.state !== "idle";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.success) onClose();
  }, [fetcher.state, fetcher.data, onClose]);

  if (!mode) return null;

  if (mode === "delete") {
    return (
      <Overlay onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-bold">Xóa bài học</h2>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-5 w-5" /></button>
          </div>
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <p>Xóa bài <strong>{lesson?.title}</strong>? Toàn bộ từ vựng, dạng bài học và tiến độ của học viên trong bài này sẽ bị xóa vĩnh viễn.</p>
          </div>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="delete" />
            <input type="hidden" name="lessonId" value={lesson?.id} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
              <Button type="submit" variant="destructive" disabled={isLoading}>
                {isLoading && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}Xóa bài học
              </Button>
            </div>
          </fetcher.Form>
        </div>
      </Overlay>
    );
  }

  const isEdit = mode === "edit";
  return (
    <Overlay onClose={onClose}>
      <fetcher.Form method="post" noValidate className="space-y-4">
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-bold">{isEdit ? "Chỉnh sửa bài học" : "Thêm bài học"}</h2>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-5 w-5" /></button>
        </div>
        {fetcher.data?.error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}
        <input type="hidden" name="intent" value={isEdit ? "edit" : "create"} />
        {isEdit && <input type="hidden" name="lessonId" value={lesson?.id} />}
        <div className="space-y-2">
          <Label htmlFor="title">Tên bài học <span className="text-destructive">*</span></Label>
          <Input id="title" name="title" defaultValue={lesson?.title} placeholder="Chào hỏi & Giới thiệu"
            aria-invalid={fetcher.data?.field === "title" || undefined} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="subtitle">Phụ đề <span className="text-destructive">*</span></Label>
          <Input id="subtitle" name="subtitle" defaultValue={lesson?.subtitle} placeholder="你好，你叫什么名字？"
            aria-invalid={fetcher.data?.field === "subtitle" || undefined} />
          <p className="text-xs text-muted-foreground">Câu tiếng Trung tiêu biểu, hiện dưới tên bài học.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="order">Thứ tự <span className="text-destructive">*</span></Label>
          <Input id="order" name="order" type="number" min={1} defaultValue={lesson?.order ?? nextOrder}
            aria-invalid={fetcher.data?.field === "order" || undefined} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
            {isEdit ? "Lưu thay đổi" : "Thêm bài học"}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}

function MockExamModal({
  course,
  exam,
  onClose,
}: {
  course: { id: string; title: string };
  exam?: MockExamRow | null;
  onClose: () => void;
}) {
  const fetcher = useFetcher<{ error?: string; field?: string; success?: boolean }>();
  const isLoading = fetcher.state !== "idle";
  const isEdit = Boolean(exam);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.success) onClose();
  }, [fetcher.state, fetcher.data, onClose]);

  return (
    <Overlay onClose={onClose}>
      <fetcher.Form method="post" noValidate className="space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold">{isEdit ? "Sửa thông tin bài thi thử" : "Tạo bài thi thử"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{course.title}</p>
          </div>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Đóng">
            <X className="h-5 w-5" />
          </button>
        </div>
        {fetcher.data?.error && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}
        <input type="hidden" name="intent" value={isEdit ? "edit-mock-exam" : "create-mock-exam"} />
        {exam && <input type="hidden" name="mockExamId" value={exam.id} />}
        <div className="space-y-2">
          <Label htmlFor="mock-exam-title">Tên bài thi thử <span className="text-destructive">*</span></Label>
          <Input
            id="mock-exam-title"
            name="title"
            autoFocus
            defaultValue={exam?.title ?? ""}
            placeholder="HSK1 - Đề thi thử số 1"
            aria-invalid={fetcher.data?.field === "title" || undefined}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="mock-exam-description">Mô tả</Label>
          <Textarea
            id="mock-exam-description"
            name="description"
            rows={3}
            defaultValue={exam?.description ?? ""}
            placeholder="Thông tin giới thiệu về đề thi thử"
          />
        </div>
        {!isEdit && (
          <p className="text-xs text-muted-foreground">Sau khi tạo, bạn sẽ được chuyển đến trang cài đặt để thêm phần thi và câu hỏi.</p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {isEdit ? "Lưu thay đổi" : "Tạo bài thi thử"}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}

function ReviewModal({
  course,
  onClose,
}: {
  course: { id: string; code: string; title: string };
  onClose: () => void;
}) {
  const fetcher = useFetcher<{ error?: string }>();
  const isLoading = fetcher.state !== "idle";

  return (
    <Overlay onClose={onClose} closeOnEscape>
      <fetcher.Form method="post" noValidate className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">Tạo bộ ôn tập</h2>
            <p className="mt-1 text-sm text-muted-foreground">{course.title}</p>
          </div>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Đóng">
            <X className="h-5 w-5" />
          </button>
        </div>
        {fetcher.data?.error && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}
        <input type="hidden" name="intent" value="create-review" />
        <div className="space-y-2">
          <Label htmlFor="review-title">Tên bộ ôn tập <span className="text-destructive">*</span></Label>
          <Input id="review-title" name="title" autoFocus maxLength={200} required placeholder="Ôn tập bài 1–5" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="review-subtitle">Mô tả <span className="text-destructive">*</span></Label>
          <Textarea id="review-subtitle" name="subtitle" rows={3} maxLength={1000} required placeholder="Nội dung cần ôn tập" />
        </div>
        <p className="text-sm text-muted-foreground">
          Sau khi tạo, bạn sẽ được chuyển đến trang quản lý để thêm câu hỏi.
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {isLoading ? "Đang tạo..." : "Tạo bộ ôn tập"}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}

function CourseExamModal({
  course,
  nextOrder,
  exam,
  onClose,
}: {
  course: { id: string; code: string; title: string };
  nextOrder: number;
  exam?: CourseExamRow;
  onClose: () => void;
}) {
  const fetcher = useFetcher<{ error?: string; field?: string; success?: boolean }>();
  const isLoading = fetcher.state !== "idle";
  const isEdit = Boolean(exam);
  const maxOrder = isEdit ? nextOrder - 1 : nextOrder;

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.success) onClose();
  }, [fetcher.state, fetcher.data, onClose]);

  return (
    <Overlay onClose={onClose} closeOnEscape>
      <fetcher.Form method="post" noValidate className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">{isEdit ? "Sửa thông tin đề kiểm tra" : "Tạo đề kiểm tra"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{course.title}</p>
          </div>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Đóng">
            <X className="h-5 w-5" />
          </button>
        </div>
        {fetcher.data?.error && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}
        <input type="hidden" name="intent" value={isEdit ? "edit-course-exam" : "create-course-exam"} />
        {exam && <input type="hidden" name="examId" value={exam.id} />}
        <div className="space-y-2">
          <Label htmlFor="course-exam-title">Tên đề kiểm tra <span className="text-destructive">*</span></Label>
          <Input
            id="course-exam-title"
            name="title"
            autoFocus
            maxLength={200}
            required
            defaultValue={exam?.title ?? ""}
            aria-invalid={fetcher.data?.field === "title" || undefined}
            placeholder="Kiểm tra giữa kỳ"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="course-exam-description">Mô tả</Label>
          <Textarea
            id="course-exam-description"
            name="description"
            rows={3}
            maxLength={2000}
            defaultValue={exam?.description ?? ""}
            placeholder="Mô tả nội dung đề kiểm tra"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="course-exam-order">Vị trí trong danh sách <span className="text-destructive">*</span></Label>
          <Input
            id="course-exam-order"
            name="order"
            type="number"
            min={1}
            max={maxOrder}
            step={1}
            defaultValue={exam?.order ?? nextOrder}
            required
            aria-invalid={fetcher.data?.field === "order" || undefined}
          />
          <p className="text-xs text-muted-foreground">
            Chọn vị trí từ 1 đến {maxOrder}{isEdit ? "." : "; mặc định là cuối danh sách."}
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {isLoading ? (isEdit ? "Đang lưu..." : "Đang tạo...") : (isEdit ? "Lưu thay đổi" : "Tạo đề kiểm tra")}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}

type AddItemType = "lesson" | "review" | "official-exam";

function AddItemModal({
  onClose,
  onSelect,
}: {
  onClose: () => void;
  onSelect: (type: AddItemType) => void;
}) {
  const options: { type: AddItemType; title: string; description: string; icon: typeof BookOpen }[] = [
    { type: "lesson", title: "Bài học", description: "Thêm một bài học vào khóa học.", icon: BookOpen },
    { type: "review", title: "Ôn tập", description: "Tạo bộ câu hỏi ôn tập cho học viên.", icon: ClipboardCheck },
    { type: "official-exam", title: "Đề kiểm tra", description: "Soạn đề kiểm tra riêng, tách biệt với bài thi thử.", icon: ClipboardCheck },
  ];

  return (
    <Overlay onClose={onClose} closeOnEscape className="max-w-lg">
      <section role="dialog" aria-modal="true" aria-labelledby="add-course-item-title" className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="add-course-item-title" className="text-lg font-bold">Thêm mục vào khóa học</h2>
            <p className="mt-1 text-sm text-muted-foreground">Chọn loại nội dung muốn tạo.</p>
          </div>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Đóng">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-2">
          {options.map(({ type, title, description, icon: Icon }) => (
            <Button
              key={type}
              type="button"
              variant="outline"
              onClick={() => onSelect(type)}
              className="h-auto w-full justify-start gap-3 whitespace-normal py-3 text-left"
            >
              <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block font-semibold">{title}</span>
                <span className="mt-0.5 block text-sm font-normal text-muted-foreground">{description}</span>
              </span>
            </Button>
          ))}
        </div>
      </section>
    </Overlay>
  );
}

export default function AdminCourseLessons() {
  const { user, course, lessons, reviewSets, courseExams, mockExams, documents } = useLoaderData<typeof loader>();
  const moveFetcher = useFetcher();
  const reviewDeleteFetcher = useFetcher<{ error?: string; success?: boolean; deletedReviewId?: string; reviewId?: string }>();
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [showMockExamModal, setShowMockExamModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showCourseExamModal, setShowCourseExamModal] = useState(false);
  const [showDocumentsModal, setShowDocumentsModal] = useState(false);
  const [editingMockExam, setEditingMockExam] = useState<MockExamRow | null>(null);
  const mockExamDeleteFetcher = useFetcher<{ error?: string; success?: boolean; deletedMockExamId?: string; mockExamId?: string }>();
  const courseExamDeleteFetcher = useFetcher<{ error?: string; success?: boolean; deletedCourseExamId?: string; examId?: string }>();
  const [editingCourseExam, setEditingCourseExam] = useState<CourseExamRow | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<DeleteConfirmation>(null);
  const [selected, setSelected] = useState<LessonRow | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);

  useEffect(() => {
    if (
      deleteConfirmation?.kind === "mock-exam"
      && mockExamDeleteFetcher.state === "idle"
      && mockExamDeleteFetcher.data?.success === true
      && mockExamDeleteFetcher.data?.deletedMockExamId === deleteConfirmation.exam.id
    ) {
      setDeleteConfirmation(null);
    }
    if (
      deleteConfirmation?.kind === "review"
      && reviewDeleteFetcher.state === "idle"
      && reviewDeleteFetcher.data?.success === true
      && reviewDeleteFetcher.data?.deletedReviewId === deleteConfirmation.review.id
    ) {
      setDeleteConfirmation(null);
    }
    if (
      deleteConfirmation?.kind === "course-exam"
      && courseExamDeleteFetcher.state === "idle"
      && courseExamDeleteFetcher.data?.success === true
      && courseExamDeleteFetcher.data?.deletedCourseExamId === deleteConfirmation.exam.id
    ) {
      setDeleteConfirmation(null);
    }
  }, [
    deleteConfirmation,
    mockExamDeleteFetcher.data,
    mockExamDeleteFetcher.state,
    reviewDeleteFetcher.data,
    reviewDeleteFetcher.state,
    courseExamDeleteFetcher.data,
    courseExamDeleteFetcher.state,
  ]);

  const open = (mode: ModalMode, l: LessonRow | null = null) => { setSelected(l); setModalMode(mode); };
  const close = useCallback(() => { setModalMode(null); setSelected(null); }, []);
  const selectAddItem = (type: AddItemType) => {
    setShowAddItemModal(false);
    if (type === "lesson") open("create");
    if (type === "review") setShowReviewModal(true);
    if (type === "official-exam") setShowCourseExamModal(true);
  };
  const nextOrder = Math.max(
    0,
    ...lessons.map((lesson) => lesson.order),
    ...reviewSets.map((review) => review.order),
    ...courseExams.map((exam) => exam.order),
  ) + 1;
  const nextItemPosition = lessons.length + reviewSets.length + courseExams.length + 1;
  const items: CourseItem[] = [
    ...lessons.map((data) => ({ kind: "lesson" as const, data })),
    ...reviewSets.map((data) => ({ kind: "review" as const, data })),
    ...courseExams.map((data) => ({ kind: "exam" as const, data })),
  ].sort((a, b) => a.data.order - b.data.order);
  const lessonNumbers = new Map(lessons.map((lesson, index) => [lesson.id, index + 1]));

  const itemKey = (item: CourseItem) => `${item.kind}:${item.data.id}`;
  const reorder = (targetKey: string) => {
    if (!draggingKey || draggingKey === targetKey) return;
    const fromIndex = items.findIndex((item) => itemKey(item) === draggingKey);
    const toIndex = items.findIndex((item) => itemKey(item) === targetKey);
    if (fromIndex < 0 || toIndex < 0) return;

    const reordered = [...items];
    const [dragged] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, dragged);
    moveFetcher.submit({
      intent: "reorder",
      items: JSON.stringify(reordered.map((item) => ({ id: item.data.id, itemType: item.kind }))),
    }, { method: "post" });
    setDraggingKey(null);
  };

  return (
    <>
      <AppShell user={user}>
        <div className="space-y-6">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-2">
              <Link to="/admin/courses"><ArrowLeft className="h-4 w-4 mr-1.5" />Quay lại khóa học</Link>
            </Button>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Nội dung khóa học</h1>
                <p className="text-muted-foreground text-sm mt-1">{course.title}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="hover:border-primary hover:bg-primary hover:text-primary-foreground" onClick={() => setShowDocumentsModal(true)}>
                  <FolderOpen className="h-4 w-4 mr-1.5" />Quản lý tài liệu
                </Button>
              </div>
            </div>
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
              <CardTitle className="text-base">Bài thi thử</CardTitle>
              <Button variant="outline" className="shrink-0 hover:border-primary hover:bg-primary hover:text-primary-foreground" onClick={() => setShowMockExamModal(true)}>
                <FileCheck2 className="h-4 w-4 mr-1.5" />Tạo bài thi thử
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {mockExams.length === 0 ? (
                <p className="px-6 pb-5 text-sm text-muted-foreground">
                  Chưa có bài thi thử. Tạo đề tại đây; bài thi thử được quản lý riêng, tách biệt với nội dung khóa học.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tên bài thi</TableHead>
                      <TableHead>Nội dung</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {mockExams.map((exam) => (
                      <TableRow key={exam.id}>
                        <TableCell className="font-medium">{exam.title}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {exam.sectionCount} phần · {exam.questionCount} câu · {exam._count.attempts} lượt làm
                        </TableCell>
                        <TableCell className="text-sm">{exam.isPublished ? "Đang phát hành" : "Bản nháp"}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button asChild size="sm" variant="outline">
                              <Link to={`/admin/courses/${course.id}/mock-exams/${exam.id}`}>
                                <Settings2 className="mr-1.5 h-4 w-4" />Soạn nội dung
                              </Link>
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Sửa thông tin"
                              onClick={() => setEditingMockExam(exam)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Xóa bài thi thử"
                              className="hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setDeleteConfirmation({ kind: "mock-exam", exam })}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {items.length === 0 ? (
            <EmptyState icon={<BookOpen className="h-10 w-10" />} title="Chưa có nội dung"
              message="Thêm mục đầu tiên vào khóa học này."
              action={<Button onClick={() => setShowAddItemModal(true)}><Plus className="h-4 w-4 mr-1.5" />Thêm mục</Button>} />
          ) : (
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
                <CardTitle className="text-base">
                  Danh sách nội dung <span className="text-sm font-normal text-muted-foreground">({items.length})</span>
                </CardTitle>
                <Button variant="outline" className="shrink-0 hover:border-primary hover:bg-primary hover:text-primary-foreground" onClick={() => setShowAddItemModal(true)}>
                  <Plus className="h-4 w-4 mr-1.5" />Thêm mục
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-20">Vị trí</TableHead>
                      <TableHead>Tên mục</TableHead>
                      <TableHead>Thông tin</TableHead>
                      <TableHead>Loại nội dung</TableHead>
                      <TableHead className="text-right">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item, i) => (
                      <TableRow
                        key={`${item.kind}-${item.data.id}`}
                        draggable
                        onDragStart={() => setDraggingKey(itemKey(item))}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={() => reorder(itemKey(item))}
                        onDragEnd={() => setDraggingKey(null)}
                        className={draggingKey === itemKey(item) ? "opacity-50" : undefined}
                      >
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" aria-label="Kéo để sắp xếp" />
                            <span className="font-mono text-sm font-medium tabular-nums w-5">{i + 1}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-start gap-2">
                            {item.kind === "review" && <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                            {item.kind === "exam" && <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                            <div>
                              <p className="font-medium">
                                {item.kind === "review"
                                  ? `Ôn tập: ${item.data.title}`
                                  : item.kind === "exam"
                                    ? `Đề kiểm tra: ${item.data.title}`
                                    : `Bài ${lessonNumbers.get(item.data.id)}: ${item.data.title}`}
                              </p>
                              {item.kind === "exam"
                                ? item.data.description && <p className="text-sm text-muted-foreground">{item.data.description}</p>
                                : <p className="text-sm text-muted-foreground">{item.data.subtitle}</p>}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground tabular-nums">
                          {item.kind === "review"
                            ? `${item.data._count.questions} câu`
                            : item.kind === "lesson"
                              ? `${item.data._count.content} từ`
                              : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground tabular-nums">
                          {item.kind === "review"
                            ? "Bộ ôn tập"
                            : item.kind === "exam"
                              ? item.data.status === "PUBLISHED" ? "Đã phát hành" : item.data.status === "ARCHIVED" ? "Đã lưu trữ" : "Bản nháp"
                              : `${item.data._count.learningBlocks} phần`}
                        </TableCell>
                        <TableCell className="text-right">
                          {item.kind === "lesson" ? (
                            <div className="flex justify-end gap-1">
                              <Button asChild variant="outline" size="sm">
                                <Link to={`/admin/lessons/${item.data.id}`}>
                                  <Settings2 className="h-4 w-4 mr-1.5" />Soạn nội dung
                                </Link>
                              </Button>
                              <Button variant="ghost" size="icon" title="Sửa thông tin" onClick={() => open("edit", item.data)}>
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" title="Xóa" onClick={() => open("delete", item.data)}
                                className="hover:text-destructive hover:bg-destructive/10">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : item.kind === "review" ? (
                            <div className="flex justify-end gap-1">
                              <Button asChild variant="outline" size="sm">
                                <Link to={`/admin/courses/${course.id}/reviews/${item.data.id}`}>
                                  <Settings2 className="mr-1.5 h-4 w-4" />Soạn nội dung
                                </Link>
                              </Button>
                              <Button asChild variant="ghost" size="icon" title="Sửa thông tin">
                                <Link to={`/admin/courses/${course.id}/reviews/${item.data.id}`}><Pencil className="h-4 w-4" /></Link>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Xóa bộ ôn tập"
                                className="hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => setDeleteConfirmation({ kind: "review", review: item.data })}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex justify-end gap-1">
                              <Button asChild variant="outline" size="sm">
                                <Link to={`/admin/courses/${course.id}/assessments/${item.data.id}`}>
                                  <Settings2 className="mr-1.5 h-4 w-4" />Soạn nội dung
                                </Link>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Sửa thông tin"
                                onClick={() => setEditingCourseExam({ ...item.data, order: i + 1 })}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Xóa đề kiểm tra"
                                className="hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => setDeleteConfirmation({ kind: "course-exam", exam: item.data })}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>
      </AppShell>
      <LessonModal
        key={modalMode ? `${modalMode}-${selected?.id ?? "new"}` : "closed"}
        mode={modalMode}
        lesson={selected}
        nextOrder={nextOrder}
        onClose={close}
      />
      {showAddItemModal && (
        <AddItemModal onClose={() => setShowAddItemModal(false)} onSelect={selectAddItem} />
      )}
      {showMockExamModal && <MockExamModal course={course} onClose={() => setShowMockExamModal(false)} />}
      {showReviewModal && <ReviewModal course={course} onClose={() => setShowReviewModal(false)} />}
      {showCourseExamModal && (
        <CourseExamModal course={course} nextOrder={nextItemPosition} onClose={() => setShowCourseExamModal(false)} />
      )}
      {editingCourseExam && (
        <CourseExamModal
          key={`edit-course-exam-${editingCourseExam.id}`}
          course={course}
          nextOrder={nextItemPosition}
          exam={editingCourseExam}
          onClose={() => setEditingCourseExam(null)}
        />
      )}
      {showDocumentsModal && (
        <CourseDocumentsModal
          course={course}
          documents={documents}
          onClose={() => setShowDocumentsModal(false)}
        />
      )}
      {editingMockExam && (
        <MockExamModal
          key={`edit-mock-exam-${editingMockExam.id}`}
          course={course}
          exam={editingMockExam}
          onClose={() => setEditingMockExam(null)}
        />
      )}
      {deleteConfirmation && (
        <Overlay
          onClose={() => {
            if (
              mockExamDeleteFetcher.state === "idle"
              && reviewDeleteFetcher.state === "idle"
              && courseExamDeleteFetcher.state === "idle"
            ) {
              setDeleteConfirmation(null);
            }
          }}
          className="max-w-lg"
        >
          {(() => {
            const isMockExam = deleteConfirmation.kind === "mock-exam";
            const isCourseExam = deleteConfirmation.kind === "course-exam";
            const title = isMockExam
              ? deleteConfirmation.exam.title
              : isCourseExam
                ? deleteConfirmation.exam.title
                : deleteConfirmation.review.title;
            const isDeleting = isMockExam
              ? mockExamDeleteFetcher.state !== "idle"
              : isCourseExam
                ? courseExamDeleteFetcher.state !== "idle"
                : reviewDeleteFetcher.state !== "idle";
            const error = isMockExam
              ? mockExamDeleteFetcher.data?.mockExamId === deleteConfirmation.exam.id
                ? mockExamDeleteFetcher.data.error
                : undefined
              : isCourseExam
                ? courseExamDeleteFetcher.data?.examId === deleteConfirmation.exam.id
                  ? courseExamDeleteFetcher.data.error
                  : undefined
                : reviewDeleteFetcher.data?.reviewId === deleteConfirmation.review.id
                  ? reviewDeleteFetcher.data.error
                  : undefined;

            return (
              <section role="alertdialog" aria-modal="true" aria-labelledby="delete-course-item-title" className="space-y-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <TriangleAlert className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <h2 id="delete-course-item-title" className="text-lg font-semibold">
                      {isMockExam ? "Xóa bài thi thử?" : isCourseExam ? "Xóa đề kiểm tra?" : "Xóa bộ ôn tập?"}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Bạn đang xóa <span className="font-medium text-foreground">“{title}”</span>.
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Đóng"
                    disabled={isDeleting}
                    onClick={() => setDeleteConfirmation(null)}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                  <p className="text-sm text-destructive">
                    {isMockExam
                      ? `Toàn bộ phần thi, câu hỏi và ${deleteConfirmation.exam._count.attempts} lượt làm của học viên sẽ bị xóa.`
                      : isCourseExam
                        ? "Toàn bộ phần và câu hỏi được soạn riêng trong đề này sẽ bị xóa."
                        : `Toàn bộ ${deleteConfirmation.review._count.questions} câu hỏi và lịch sử ôn tập của học viên sẽ bị xóa.`}
                  </p>
                  <p className="mt-2 text-xs font-medium text-destructive">Thao tác này không thể hoàn tác.</p>
                </div>

                {error && (
                  <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                    {error}
                  </p>
                )}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isDeleting}
                    onClick={() => setDeleteConfirmation(null)}
                  >
                    Giữ lại
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={isDeleting}
                    onClick={() => {
                      if (deleteConfirmation.kind === "mock-exam") {
                        mockExamDeleteFetcher.submit(
                          { intent: "delete-mock-exam", mockExamId: deleteConfirmation.exam.id },
                          { method: "post" },
                        );
                      } else if (deleteConfirmation.kind === "course-exam") {
                        courseExamDeleteFetcher.submit(
                          { intent: "delete-course-exam", examId: deleteConfirmation.exam.id },
                          { method: "post" },
                        );
                      } else {
                        reviewDeleteFetcher.submit(
                          { intent: "delete-review", reviewId: deleteConfirmation.review.id },
                          { method: "post" },
                        );
                      }
                    }}
                  >
                    {isDeleting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    {isDeleting ? "Đang xóa..." : isMockExam ? "Xóa bài thi thử" : isCourseExam ? "Xóa đề kiểm tra" : "Xóa bộ ôn tập"}
                  </Button>
                </div>
              </section>
            );
          })()}
        </Overlay>
      )}
    </>
  );
}
