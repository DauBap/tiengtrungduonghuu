import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { getUserFromSession } from "~/lib/session.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await getUserFromSession(request);
  if (user?.mustChangePassword) return redirect("/change-password");
  if (user) {
    const dest = { admin: "/admin", teacher: "/teacher", student: "/student" };
    return redirect(dest[user.role]);
  }
  return null;
}

export function meta() {
  return [
    { title: "Tiếng Trung Dương Hữu | Học từ vựng HSK, luyện thi HSK 1–6 (3.0)" },
    {
      name: "description",
      content:
        "Trung tâm Tiếng Trung Dương Hữu với đội ngũ giảng viên tiếng Trung. Luyện HSK 1–6 theo chương trình HSK 3.0, giao tiếp, tiếng Trung cho người đi làm. Học từ vựng HSK 1–9 và làm bài kiểm tra ngay trên web.",
    },
    { property: "og:title", content: "Tiếng Trung Dương Hữu" },
    {
      property: "og:description",
      content:
        "Luyện HSK 1–6 theo chương trình HSK 3.0, giao tiếp, tiếng Trung cho người đi làm. Có nhóm kèm 6 học viên và kèm 1–1.",
    },
  ];
}

export default function Index() {
  return (
    <iframe
      title="Giới thiệu Tiếng Trung Dương Hữu"
      src="/gioi-thieu.html"
      className="fixed inset-0 h-screen w-full border-0"
      style={{ height: "100dvh" }}
    />
  );
}
