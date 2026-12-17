import { Link, useLocation } from "react-router";
import { BookOpen, Layers, ListChecks } from "lucide-react";
import { cn } from "~/lib/utils";

export function CourseAssessmentTabs({
  courseId,
  assessmentId,
}: {
  courseId: string;
  assessmentId: string;
}) {
  const basePath = `/admin/courses/${courseId}/assessments/${assessmentId}`;
  const pathname = useLocation().pathname;
  const tabs = [
    { path: basePath, label: "Tổng quan", icon: BookOpen },
    { path: `${basePath}/structure`, label: "Cấu trúc", icon: Layers },
    { path: `${basePath}/questions`, label: "Câu hỏi", icon: ListChecks },
  ];

  return (
    <nav aria-label="Các mục của đề kiểm tra" className="flex flex-wrap gap-1 border-b">
      {tabs.map(({ path, label, icon: Icon }) => {
        const active = path === basePath ? pathname === path : pathname.startsWith(path);
        return (
          <Link
            key={path}
            to={path}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
