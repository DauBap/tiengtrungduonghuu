import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireRole(request, ["admin"]);
  const exam = await prisma.exam.findUnique({
    where: { id: params.examId! },
    select: { id: true },
  });
  if (!exam) throw new Response("Không tìm thấy bài thi", { status: 404 });
  return { examId: exam.id };
}

export default function ExamQuestionsPlaceholder() {
  useLoaderData<typeof loader>();
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Câu hỏi trong đề</CardTitle></CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Trang này thuộc module Bài thi. Đề kiểm tra trong khóa học có bộ soạn câu hỏi riêng, không dùng Kho câu hỏi.
      </CardContent>
    </Card>
  );
}
