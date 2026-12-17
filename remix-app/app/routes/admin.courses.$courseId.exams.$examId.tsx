import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireRole(request, ["admin"]);
  const assessment = await prisma.courseAssessment.findFirst({
    where: { id: params.examId!, courseId: params.courseId! },
    select: { id: true },
  });
  if (!assessment) throw new Response("Không tìm thấy đề kiểm tra trong khóa học", { status: 404 });
  return redirect(`/admin/courses/${params.courseId}/assessments/${assessment.id}`);
}

export default function LegacyCourseExamRedirect() {
  return null;
}
