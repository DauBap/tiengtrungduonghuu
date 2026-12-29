import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, redirect, useFetcher, useLoaderData } from "react-router";
import { useState } from "react";
import { AppShell } from "~/components/layout/app-shell";
import { QuestionResultFilter, type QuestionResultFilterValue } from "~/components/common/question-result-filter";
import { VocabularyTest } from "~/components/lessons/vocabulary-test";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { getCourseById, isEnrolled, upsertLessonProgress } from "~/lib/db.server";
import { gradeVocabularyTest, createVocabularyTest, type VocabularyTestWord } from "~/lib/vocabulary-test";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";
import { recordLessonTabAttempt } from "~/lib/lesson-tab-progress.server";
import { ArrowLeft, Check, ChevronDown, ClipboardCheck, X } from "lucide-react";
import { getAssessmentDraft, deleteAssessmentDraft } from "~/lib/assessment-drafts.server";
import type { AssessmentDraftData } from "~/lib/assessment-drafts";
import { useAssessmentDraft } from "~/hooks/use-assessment-draft";
import { AssessmentDraftStatus } from "~/components/lessons/assessment-draft-status";
import { parseVocabularyTestDraft, type VocabularyTestDraft } from "~/components/lessons/vocabulary-test";
import { LessonPinyinVisibilityProvider } from "~/components/lessons/lesson-pinyin-visibility";
import { SettingsMenu } from "~/components/layout/settings-menu";

type CourseLesson = {
  id: string;
  order: number;
  title: string;
  test: { passScore: number } | null;
  content: VocabularyTestWord[];
};

function getSelectedLessonIds(request: Request) {
  return [...new Set(new URL(request.url).searchParams.getAll("lessonId").filter(Boolean))];
}

async function getCourseLessons(courseId: string): Promise<CourseLesson[]> {
  return prisma.lesson.findMany({
    where: { courseId },
    orderBy: { order: "asc" },
    select: {
      id: true,
      order: true,
      title: true,
      test: { select: { passScore: true } },
      content: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          chinese: true,
          chineseAlternatives: true,
          pinyin: true,
          translation: true,
          translationAlternatives: true,
          wordTypes: true,
        },
      },
    },
  });
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["student"]);
  const courseId = params.courseId!;
  const [course, enrolled] = await Promise.all([
    getCourseById(courseId),
    isEnrolled(user.id, courseId),
  ]);
  if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });
  if (!enrolled) throw new Response("Không có quyền truy cập", { status: 403 });

  const lessonIds = getSelectedLessonIds(request);
  if (lessonIds.length === 0) throw redirect(`/student/courses/${courseId}`);

  const courseLessons = await getCourseLessons(courseId);
  const lessons = courseLessons.filter((lesson) => lessonIds.includes(lesson.id));
  if (lessons.length !== lessonIds.length) throw new Response("Bài học không thuộc khóa học này", { status: 404 });

  const selectedWords = lessons.flatMap((lesson) => lesson.content);
  const questionSets = {
    sameWordType: createVocabularyTest(selectedWords, courseLessons.flatMap((lesson) => lesson.content), true),
    random: [],
  };
  const draftScope = { kind: "combined-test", courseId, lessonIds: lessons.map((lesson) => lesson.id) } as const;
  const savedDraft = await getAssessmentDraft(user.id, draftScope);
  const initialDraft = parseVocabularyTestDraft(savedDraft?.data);

  return {
    user,
    courseId,
    courseTitle: course.title,
    lessons: lessons.map(({ id, order, title }) => ({ id, order, title })),
    questionSets,
    questionCount: questionSets.sameWordType.length,
    initialDraft,
    hasSavedDraft: initialDraft !== null,
    draftScope,
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const user = await requireRole(request, ["student"]);
  const courseId = params.courseId!;
  const enrolled = await isEnrolled(user.id, courseId);
  if (!enrolled) throw new Response("Không có quyền truy cập", { status: 403 });

  const formData = await request.formData();
  if (formData.get("intent") !== "submit-combined-test") {
    throw new Response("Thao tác không hợp lệ", { status: 400 });
  }

  const lessonIds = getSelectedLessonIds(request);
  if (lessonIds.length === 0) throw new Response("Chưa chọn bài học", { status: 400 });
  const courseLessons = await getCourseLessons(courseId);
  const lessons = courseLessons.filter((lesson) => lessonIds.includes(lesson.id));
  if (lessons.length !== lessonIds.length) throw new Response("Bài học không thuộc khóa học này", { status: 404 });

  const lessonsWithVocabulary = lessons.filter((lesson) => lesson.content.length > 0);
  const totalCount = lessonsWithVocabulary.reduce((count, lesson) => count + lesson.content.length, 0);
  if (totalCount === 0) return { error: "Các bài đã chọn chưa có từ vựng để kiểm tra." as const };

  const lessonResults = lessonsWithVocabulary.map((lesson) => {
    const answers = new FormData();
    for (const word of lesson.content) {
      const response = formData.get(`response-${word.id}`);
      answers.set(`response-${word.id}`, typeof response === "string" ? response : "");
      answers.set(`direction-${word.id}`, "vi2zh");
    }

    return {
      lesson,
      result: gradeVocabularyTest(lesson.content, answers, lesson.test?.passScore ?? 50),
    };
  });

  const completedAt = new Date();
  await Promise.all(lessonResults.map(async ({ lesson, result }) => {
    if (result.passed) await upsertLessonProgress(user.id, lesson.id, { testCompleted: true });

    await recordLessonTabAttempt(prisma, {
      userId: user.id,
      lessonId: lesson.id,
      tab: "VOCABULARY_TEST",
      mode: "vi2zh",
      score: result.percentage,
      correctCount: result.correctCount,
      totalCount: result.questionCount,
      passed: result.passed,
      startedAt: completedAt,
      completedAt,
      details: {
        combined: true,
        earnedPoints: result.earnedPoints,
        totalPoints: result.totalPoints,
        blankCount: result.blankCount,
        passScore: result.passScore,
        results: result.results,
      },
    });
  }));
  await deleteAssessmentDraft(user.id, {
    kind: "combined-test",
    courseId,
    lessonIds: lessons.map((lesson) => lesson.id),
  });

  const correctCount = lessonResults.reduce((count, item) => count + item.result.correctCount, 0);
  return {
    score: Math.round((correctCount / totalCount) * 10000) / 100,
    correctCount,
    totalCount,
    passedLessons: lessonResults.filter((item) => item.result.passed).length,
    lessonCount: lessonResults.length,
    lessonResults: lessonResults.map(({ lesson, result }) => ({
      id: lesson.id,
      title: lesson.title,
      score: result.percentage,
      passed: result.passed,
      questions: result.results.map((question, index) => ({
        id: question.id,
        number: index + 1,
        prompt: question.prompt,
        correct: question.correct,
        given: question.given,
        correctAnswer: question.correctAnswer,
      })),
    })),
  };
}

export default function CombinedVocabularyTest() {
  const { user, courseId, courseTitle, lessons, questionSets, questionCount, initialDraft, hasSavedDraft, draftScope } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const result = fetcher.data && "lessonResults" in fetcher.data && Array.isArray(fetcher.data.lessonResults)
    ? fetcher.data
    : null;
  const error = fetcher.data && "error" in fetcher.data ? fetcher.data.error : null;
  const lessonResults = result?.lessonResults ?? [];
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [questionFilter, setQuestionFilter] = useState<QuestionResultFilterValue>("all");
  const lessonSummary = lessons.map((lesson) => `Bài ${lesson.order}: ${lesson.title}`).join(" · ");
  const draft = useAssessmentDraft<VocabularyTestDraft & AssessmentDraftData>({
    scope: draftScope,
    initialData: initialDraft ?? {
      direction: "vi2zh",
      displayMode: "paged",
      started: false,
      runQuestions: [],
      index: 0,
      pageIndex: 0,
      answers: {},
    },
    initialSaved: hasSavedDraft,
    enabled: !result,
  });

  return (
    <AppShell user={user}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Button asChild variant="ghost" size="sm" className="mb-2">
              <Link to={`/student/courses/${courseId}`}><ArrowLeft className="mr-1.5 h-4 w-4" />Quay lại khóa học</Link>
            </Button>
            <h1 className="text-2xl font-bold tracking-tight">Thi tổng hợp từ vựng</h1>
            <p className="mt-1 text-sm text-muted-foreground">{courseTitle} · {lessons.length} bài · {questionCount} câu</p>
          </div>
          <SettingsMenu align="right" pinyinTabKey="COMBINED_TEST" />
        </div>

        {result && (
          <section aria-live="polite" className="space-y-3 rounded-lg border bg-card p-4">
            <div>
              <h2 className="font-semibold">Đã ghi nhận kết quả</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Đúng {result.correctCount}/{result.totalCount} câu · {result.score}% · Đạt {result.passedLessons}/{result.lessonCount} bài
              </p>
            </div>
            <ul className="divide-y rounded-md border">
              {lessonResults.map((lesson) => {
                const isExpanded = expandedLessonId === lesson.id;
                const counts = {
                  all: lesson.questions.length,
                  correct: lesson.questions.filter((question) => question.correct).length,
                  incorrect: lesson.questions.filter((question) => !question.correct).length,
                };
                const visibleQuestions = lesson.questions.filter((question) =>
                  questionFilter === "all" || question.correct === (questionFilter === "correct")
                );

                return (
                  <li key={lesson.id}>
                    <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <span className="min-w-0">{lesson.title}</span>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={isExpanded ? `combined-test-review-${lesson.id}` : undefined}
                        aria-label={`${isExpanded ? "Ẩn" : "Xem"} chi tiết bài ${lesson.title}: ${lesson.score}%`}
                        onClick={() => {
                          setExpandedLessonId(isExpanded ? null : lesson.id);
                          setQuestionFilter("all");
                        }}
                        className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          lesson.passed
                            ? "text-success hover:bg-success/10"
                            : "text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {lesson.score}% · {lesson.passed ? "Đạt" : "Chưa đạt"}
                        <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`} aria-hidden="true" />
                      </button>
                    </div>
                    {isExpanded && (
                      <section
                        id={`combined-test-review-${lesson.id}`}
                        aria-label={`Kết quả chi tiết bài ${lesson.title}`}
                        className="space-y-3 border-t bg-muted/20 p-3 sm:p-4"
                      >
                        <QuestionResultFilter
                          value={questionFilter}
                          onChange={setQuestionFilter}
                          options={[
                            { value: "all", label: "Tất cả", count: counts.all },
                            { value: "correct", label: "Đúng", count: counts.correct },
                            { value: "incorrect", label: "Sai", count: counts.incorrect },
                          ]}
                        />
                        <p className="text-xs text-muted-foreground" aria-live="polite">
                          Hiển thị {visibleQuestions.length}/{lesson.questions.length} câu
                        </p>
                        {visibleQuestions.length === 0 ? (
                          <p role="status" className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
                            Không có câu nào trong bộ lọc này.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {visibleQuestions.map((question) => (
                              <article
                                key={question.id}
                                className={`space-y-2 rounded-lg border p-3 text-sm ${
                                  question.correct
                                    ? "border-success/30 bg-success/5"
                                    : "border-destructive/30 bg-destructive/5"
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  {question.correct
                                    ? <Check className="h-4 w-4 text-success" aria-hidden="true" />
                                    : <X className="h-4 w-4 text-destructive" aria-hidden="true" />}
                                  <span className="font-medium">
                                    Câu {question.number} · {question.correct ? "Đúng" : "Sai"}
                                  </span>
                                </div>
                                <p className="font-medium">{question.prompt}</p>
                                <p className="text-muted-foreground">
                                  Bạn trả lời: <span className="font-medium text-foreground">{question.given || "Chưa trả lời"}</span>
                                </p>
                                <p className="text-muted-foreground">
                                  Đáp án: <span className="font-medium text-foreground">{question.correctAnswer}</span>
                                </p>
                              </article>
                            ))}
                          </div>
                        )}
                      </section>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {questionCount > 0 ? (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardCheck className="h-4 w-4" />Việt → Trung
              </CardTitle>
              <CardDescription>
                Đọc nghĩa tiếng Việt rồi chọn từ tiếng Trung. Kết quả được lưu riêng cho từng bài.
              </CardDescription>
              <p className="text-xs text-muted-foreground">{lessonSummary}</p>
            </CardHeader>
            <CardContent>
              <div className="mb-3">
                <AssessmentDraftStatus
                  isSaving={draft.isSaving}
                  hasSaved={draft.hasSaved}
                  error={draft.error}
                />
              </div>
              {error && (
                <div role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                  {error}
                </div>
              )}
              <fetcher.Form method="post">
                <input type="hidden" name="intent" value="submit-combined-test" />
                <LessonPinyinVisibilityProvider tab="COMBINED_TEST">
                  <VocabularyTest
                    questionSets={questionSets}
                    timeLimitMinutes={null}
                    fixedDirection="vi2zh"
                    pageSize={10}
                    isSubmitting={fetcher.state !== "idle"}
                    initialDraft={initialDraft}
                    onDraftChange={draft.update}
                    onClearDraft={draft.clear}
                    draftSaving={draft.isSaving}
                  />
                </LessonPinyinVisibilityProvider>
              </fetcher.Form>
            </CardContent>
          </Card>
        ) : (
          <p role="status" className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Các bài đã chọn chưa có từ vựng để kiểm tra.
          </p>
        )}
      </div>
    </AppShell>
  );
}
