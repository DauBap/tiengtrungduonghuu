import { Prisma } from "@prisma/client";
import type { CourseAssessmentAnswerValue, CourseAssessmentSnapshotQuestion, CourseAssessmentSnapshotSection } from "~/lib/course-assessment";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, redirect, useActionData, useFetcher, useLoaderData } from "react-router";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Clock3, Headphones, Send, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AppShell } from "~/components/layout/app-shell";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { isEnrolled } from "~/lib/db.server";
import {
  calculateCourseAssessmentResult,
  formatCourseAssessmentQuestionPrompt,
  hideCourseAssessmentPinyin,
  parseCourseAssessmentAnswerResponse,
  readCourseAssessmentSnapshot,
} from "~/lib/course-assessment";
import { prisma } from "~/lib/prisma.server";
import { requireRole } from "~/lib/session.server";

type Answers = Record<string, CourseAssessmentAnswerValue>;
type ActionData = { error?: string; saved?: boolean };
type TeacherGrade = { score: number | null; feedback: string };
type StudentAssessmentQuestion = CourseAssessmentSnapshotQuestion & { teacherGrade: TeacherGrade | null };
type StudentAssessmentSection = Omit<CourseAssessmentSnapshotSection, "questions"> & {
  questions: StudentAssessmentQuestion[];
};

function parseAnswerMap(value: unknown, questions: CourseAssessmentSnapshotQuestion[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false as const, error: "Dữ liệu câu trả lời không hợp lệ." };
  }
  const questionsById = new Map(questions.map((question) => [question.id, question]));
  const answers: Answers = {};
  for (const [questionId, answer] of Object.entries(value)) {
    const question = questionsById.get(questionId);
    if (!question) return { ok: false as const, error: "Có câu trả lời không thuộc đề kiểm tra." };
    const parsed = parseCourseAssessmentAnswerResponse(question.type, question.payload, answer);
    if (!parsed.ok) return parsed;
    answers[questionId] = parsed.data;
  }
  return { ok: true as const, data: answers };
}

function hasAnswer(value: CourseAssessmentAnswerValue | undefined) {
  return Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.trim().length > 0;
}

function readTeacherGrades(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return new Map<string, TeacherGrade>();
  const grades = new Map<string, TeacherGrade>();
  for (const [questionId, grade] of Object.entries(value)) {
    if (!grade || typeof grade !== "object" || Array.isArray(grade)) continue;
    const record = grade as Record<string, unknown>;
    if (typeof record.score !== "number" || !Number.isFinite(record.score)) continue;
    grades.set(questionId, {
      score: record.score,
      feedback: typeof record.feedback === "string" ? record.feedback : "",
    });
  }
  return grades;
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["student"]);
  const courseId = params.courseId!;
  if (!(await isEnrolled(user.id, courseId))) throw new Response("Bạn không thuộc khóa học này", { status: 403 });

  const [course, attempt] = await Promise.all([
    prisma.course.findUnique({ where: { id: courseId }, select: { id: true, title: true } }),
    prisma.courseAssessmentAttempt.findFirst({
      where: {
        id: params.attemptId!,
        assessmentId: params.assessmentId!,
        userId: user.id,
        assessment: { is: { courseId } },
      },
      select: {
        id: true,
        attemptNumber: true,
        status: true,
        startedAt: true,
        expiresAt: true,
        questionSnapshot: true,
        answers: true,
        grades: true,
        totalPoints: true,
        earnedPoints: true,
        percentage: true,
        passed: true,
        pendingManualCount: true,
        passScore: true,
        showScore: true,
        showAnswers: true,
        showExplanations: true,
        autoSubmitOnExpire: true,
        assessment: { select: { id: true, title: true } },
      },
    }),
  ]);
  if (!course) throw new Response("Không tìm thấy khóa học", { status: 404 });
  if (!attempt) throw new Response("Không tìm thấy lượt làm bài", { status: 404 });

  const snapshot = readCourseAssessmentSnapshot(attempt.questionSnapshot);
  const questions = snapshot.flatMap((section) => section.questions);
  const parsedAnswers = parseAnswerMap(attempt.answers, questions);
  if (!parsedAnswers.ok) throw new Response(parsedAnswers.error, { status: 500 });
  const teacherGrades = readTeacherGrades(attempt.grades);

  const finished = attempt.status !== "IN_PROGRESS";
  const revealAnswers = finished && attempt.showAnswers;
  const safeSnapshot: StudentAssessmentSection[] = snapshot.map((section) => ({
    ...section,
    questions: section.questions.map((question) => {
      const teacherGrade = attempt.status === "GRADED" ? teacherGrades.get(question.id) : undefined;
      return {
        ...question,
        teacherGrade: teacherGrade && (attempt.showScore || teacherGrade.feedback)
          ? { ...teacherGrade, score: attempt.showScore ? teacherGrade.score : null }
          : null,
        explanation: finished && attempt.showExplanations ? question.explanation : null,
        payload: {
          ...question.payload,
          options: question.payload.options.map((option) => ({
            content: option.content,
            isCorrect: revealAnswers && option.isCorrect,
            order: option.order,
          })),
          orderedTokens: revealAnswers ? question.payload.orderedTokens : [],
          answerKey: revealAnswers ? question.payload.answerKey : "",
          acceptedAnswers: revealAnswers ? question.payload.acceptedAnswers : [],
          transcript: revealAnswers ? question.payload.transcript : "",
          rubric: "",
        },
      };
    }),
  }));

  return {
    user,
    course,
    assessment: attempt.assessment,
    attempt: {
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      startedAt: attempt.startedAt.toISOString(),
      expiresAt: attempt.expiresAt?.toISOString() ?? null,
      answers: parsedAnswers.data,
      totalPoints: attempt.showScore ? attempt.totalPoints : null,
      earnedPoints: attempt.showScore ? attempt.earnedPoints : null,
      percentage: attempt.showScore ? attempt.percentage : null,
      passed: attempt.showScore ? attempt.passed : null,
      pendingManualCount: attempt.pendingManualCount,
      passScore: attempt.passScore,
      showScore: attempt.showScore,
      showAnswers: attempt.showAnswers,
      showExplanations: attempt.showExplanations,
      autoSubmitOnExpire: attempt.autoSubmitOnExpire,
    },
    sections: safeSnapshot,
  };
}

export async function action({ request, params }: ActionFunctionArgs): Promise<ActionData | Response> {
  const user = await requireRole(request, ["student"]);
  const courseId = params.courseId!;
  const assessmentId = params.assessmentId!;
  if (!(await isEnrolled(user.id, courseId))) throw new Response("Bạn không thuộc khóa học này", { status: 403 });

  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent !== "save" && intent !== "submit") return { error: "Thao tác không hợp lệ." };

  const attempt = await prisma.courseAssessmentAttempt.findFirst({
    where: {
      id: params.attemptId!,
      assessmentId,
      userId: user.id,
      assessment: { is: { courseId } },
    },
    select: {
      id: true,
      status: true,
      expiresAt: true,
      questionSnapshot: true,
      passScore: true,
    },
  });
  if (!attempt) throw new Response("Không tìm thấy lượt làm bài", { status: 404 });
  if (attempt.status !== "IN_PROGRESS") {
    return redirect(`/student/courses/${courseId}/assessments/${assessmentId}/attempts/${attempt.id}`);
  }

  const snapshot = readCourseAssessmentSnapshot(attempt.questionSnapshot);
  const questions = snapshot.flatMap((section) => section.questions);
  let submittedValue: unknown;
  try {
    submittedValue = JSON.parse(String(form.get("answers") ?? ""));
  } catch {
    return { error: "Không đọc được câu trả lời. Vui lòng thử lại." };
  }
  const parsedAnswers = parseAnswerMap(submittedValue, questions);
  if (!parsedAnswers.ok) return { error: parsedAnswers.error };

  if (intent === "save") {
    if (attempt.expiresAt && attempt.expiresAt <= new Date()) {
      return { error: "Thời gian làm bài đã hết. Hãy nộp bài để ghi nhận câu trả lời." };
    }
    const saved = await prisma.courseAssessmentAttempt.updateMany({
      where: { id: attempt.id, userId: user.id, status: "IN_PROGRESS" },
      data: { answers: parsedAnswers.data as Prisma.InputJsonValue },
    });
    if (saved.count !== 1) {
      return redirect(`/student/courses/${courseId}/assessments/${assessmentId}/attempts/${attempt.id}`);
    }
    return { saved: true };
  }

  const now = new Date();
  const expired = attempt.expiresAt !== null && attempt.expiresAt <= now;
  const missingRequired = questions.find((question) => question.required && !hasAnswer(parsedAnswers.data[question.id]));
  if (missingRequired && !expired) {
    return { error: "Vui lòng trả lời tất cả câu hỏi bắt buộc trước khi nộp bài." };
  }

  const result = calculateCourseAssessmentResult(questions, parsedAnswers.data, {}, attempt.passScore);
  const updated = await prisma.courseAssessmentAttempt.updateMany({
    where: { id: attempt.id, userId: user.id, status: "IN_PROGRESS" },
    data: {
      status: result.pendingManualCount > 0 ? "SUBMITTED" : "GRADED",
      answers: parsedAnswers.data as Prisma.InputJsonValue,
      submittedAt: now,
      totalPoints: result.totalPoints,
      earnedPoints: result.earnedPoints,
      percentage: result.percentage,
      passed: result.passed,
      pendingManualCount: result.pendingManualCount,
    },
  });
  if (updated.count !== 1) {
    return redirect(`/student/courses/${courseId}/assessments/${assessmentId}/attempts/${attempt.id}`);
  }
  return redirect(`/student/courses/${courseId}/assessments/${assessmentId}/attempts/${attempt.id}`);
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export default function StudentCourseAssessmentAttempt() {
  const data = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const saveFetcher = useFetcher<typeof action>();
  const [answers, setAnswers] = useState<Answers>(data.attempt.answers);
  const [dirty, setDirty] = useState(false);
  const [showPinyin, setShowPinyin] = useState(false);
  const [now, setNow] = useState(Date.now());
  const formRef = useRef<HTMLFormElement>(null);
  const submitConfirmationRef = useRef<HTMLDialogElement>(null);
  const submitOnExpireRef = useRef(false);
  const serializedAnswers = useMemo(() => JSON.stringify(answers), [answers]);
  const submit = saveFetcher.submit;
  const fetcherState = saveFetcher.state;
  const fetcherData = saveFetcher.data;
  const isInProgress = data.attempt.status === "IN_PROGRESS";
  const deadline = data.attempt.expiresAt ? Date.parse(data.attempt.expiresAt) : null;
  const remainingSeconds = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const isExpired = remainingSeconds === 0;

  useEffect(() => {
    if (!isInProgress || deadline === null) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [deadline, isInProgress]);

  useEffect(() => {
    if (!isInProgress || !dirty || isExpired || fetcherState !== "idle" || submitOnExpireRef.current) return;
    const timeout = window.setTimeout(() => {
      if (submitOnExpireRef.current) return;
      const formData = new FormData();
      formData.set("intent", "save");
      formData.set("answers", serializedAnswers);
      submit(formData, { method: "post" });
      setDirty(false);
    }, 650);
    return () => window.clearTimeout(timeout);
  }, [dirty, fetcherState, isExpired, isInProgress, serializedAnswers, submit]);

  useEffect(() => {
    if (!isInProgress || !isExpired || !data.attempt.autoSubmitOnExpire || submitOnExpireRef.current) return;
    const form = formRef.current;
    if (!form) return;
    submitOnExpireRef.current = true;
    submitConfirmationRef.current?.close();
    const intent = form.elements.namedItem("intent");
    if (intent instanceof HTMLInputElement) intent.value = "submit";
    form.requestSubmit();
  }, [data.attempt.autoSubmitOnExpire, isExpired, isInProgress]);

  const updateAnswer = (questionId: string, value: CourseAssessmentAnswerValue) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
    setDirty(true);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (submitOnExpireRef.current) return;
    event.preventDefault();
    const dialog = submitConfirmationRef.current;
    if (!dialog) throw new Error("Không tìm thấy hộp thoại xác nhận nộp bài.");
    if (!dialog.open) dialog.showModal();
  };

  const finished = !isInProgress;
  let nextQuestionNumber = 1;
  const numberedSections = data.sections.map((section) => {
    const firstQuestionNumber = nextQuestionNumber;
    nextQuestionNumber += section.questions.length;
    return { section, firstQuestionNumber };
  });

  return (
    <AppShell user={data.user}>
      <div className="mx-auto max-w-4xl space-y-5">
        <Button asChild variant="ghost" size="sm">
          <Link to={`/student/courses/${data.course.id}/assessments/${data.assessment.id}`}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />Thông tin đề
          </Link>
        </Button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{data.assessment.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Lượt làm {data.attempt.attemptNumber} · {
                data.attempt.status === "GRADED" ? "Đã chấm" : finished ? "Đã nộp" : "Đang làm"
              }
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={showPinyin ? "secondary" : "outline"}
              aria-pressed={showPinyin}
              aria-label="Phiên âm"
              onClick={() => setShowPinyin((current) => !current)}
            >
              Phiên âm: {showPinyin ? "Bật" : "Tắt"}
            </Button>
            {isInProgress && remainingSeconds !== null && (
              <div
                className={`flex items-center gap-2 rounded-md border px-3 py-2 font-mono text-lg tabular-nums ${
                  remainingSeconds < 300 ? "border-destructive/40 text-destructive" : "text-foreground"
                }`}
                aria-label={`Thời gian còn lại ${formatTime(remainingSeconds)}`}
              >
                <Clock3 className="h-4 w-4" />
                {formatTime(remainingSeconds)}
              </div>
            )}
          </div>
        </div>

        {actionData?.error && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {actionData.error}
          </p>
        )}
        {saveFetcher.data?.error && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {saveFetcher.data.error}
          </p>
        )}

        {finished && (
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <p className="font-medium">
                  {data.attempt.pendingManualCount > 0
                    ? `Đã nộp · ${data.attempt.pendingManualCount} câu đang chờ giáo viên chấm`
                    : data.attempt.showScore
                      ? data.attempt.passed ? "Đạt yêu cầu" : "Chưa đạt yêu cầu"
                      : "Đã ghi nhận bài làm"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {data.attempt.showScore && data.attempt.percentage !== null
                    ? `${data.attempt.earnedPoints ?? 0} / ${data.attempt.totalPoints ?? 0} điểm · ${data.attempt.percentage}%`
                    : data.attempt.pendingManualCount > 0
                      ? "Kết quả cuối cùng sẽ có sau khi được chấm."
                      : !data.attempt.showScore ? "Giáo viên sẽ công bố điểm sau." : ""}
                </p>
              </div>
              {data.attempt.showScore && data.attempt.percentage !== null && (
                <p className="text-3xl font-semibold tabular-nums">{data.attempt.percentage}%</p>
              )}
            </CardContent>
          </Card>
        )}

        <Form method="post" ref={formRef} onSubmit={handleSubmit} className="space-y-5">
          <input type="hidden" name="intent" value="submit" />
          <input type="hidden" name="answers" value={serializedAnswers} />

          {numberedSections.map(({ section, firstQuestionNumber }, sectionIndex) => (
            <AssessmentSection
              key={section.id}
              section={section}
              sectionIndex={sectionIndex}
              firstQuestionNumber={firstQuestionNumber}
              answers={answers}
              updateAnswer={updateAnswer}
              disabled={finished || (isExpired && !data.attempt.autoSubmitOnExpire)}
              showResults={finished}
              showAnswers={data.attempt.showAnswers}
              showExplanations={data.attempt.showExplanations}
              showPinyin={showPinyin}
            />
          ))}

          {isInProgress ? (
            <div className="sticky bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/95 p-3 shadow-md backdrop-blur supports-[backdrop-filter]:bg-background/80">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {fetcherState !== "idle" ? "Đang lưu câu trả lời…" : fetcherData?.saved ? "Đã lưu tự động" : dirty ? "Đang lưu thay đổi…" : "Câu trả lời được lưu tự động"}
                {isExpired && !data.attempt.autoSubmitOnExpire ? " · Hết giờ, hãy nộp bài." : ""}
              </p>
              <Button type="submit" disabled={fetcherState !== "idle" || dirty}>
                Nộp bài kiểm tra
              </Button>
            </div>
          ) : (
            <div className="flex justify-end">
              <Button asChild variant="outline">
                <Link to={`/student/courses/${data.course.id}`}>Về khóa học</Link>
              </Button>
            </div>
          )}

          <dialog
            ref={submitConfirmationRef}
            aria-labelledby="submit-assessment-title"
            aria-describedby="submit-assessment-description"
            className="fixed inset-0 m-0 grid h-dvh w-screen max-h-none max-w-none place-items-center overflow-y-auto border-0 bg-transparent p-4 text-foreground backdrop:bg-black/50 [&:not([open])]:hidden"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border bg-background text-foreground shadow-xl">
              <div className="border-b bg-primary/5 p-5">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Send className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="submit-assessment-title" className="text-lg font-semibold">Nộp bài kiểm tra?</h2>
                    <p id="submit-assessment-description" className="mt-1 text-sm text-muted-foreground">
                      Sau khi nộp, bạn sẽ không thể thay đổi câu trả lời.
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex flex-col-reverse gap-2 border-t bg-muted/20 p-4 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  autoFocus
                  onClick={() => submitConfirmationRef.current?.close()}
                >
                  Tiếp tục làm bài
                </Button>
                <Button
                  type="button"
                  disabled={fetcherState !== "idle" || dirty}
                  onClick={() => {
                    const form = formRef.current;
                    if (!form) return;
                    submitOnExpireRef.current = true;
                    submitConfirmationRef.current?.close();
                    form.requestSubmit();
                  }}
                >
                  <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />Xác nhận nộp bài
                </Button>
              </div>
            </div>
          </dialog>
        </Form>
      </div>
    </AppShell>
  );
}

function AssessmentSection({
  section,
  sectionIndex,
  firstQuestionNumber,
  answers,
  updateAnswer,
  disabled,
  showResults,
  showAnswers,
  showExplanations,
  showPinyin,
}: {
  section: StudentAssessmentSection;
  sectionIndex: number;
  firstQuestionNumber: number;
  answers: Answers;
  updateAnswer: (questionId: string, value: CourseAssessmentAnswerValue) => void;
  disabled: boolean;
  showResults: boolean;
  showAnswers: boolean;
  showExplanations: boolean;
  showPinyin: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{section.title || `Phần ${sectionIndex + 1}`}</CardTitle>
        {section.description && (
          <CardDescription>
            {showPinyin ? section.description : hideCourseAssessmentPinyin(section.description)}
          </CardDescription>
        )}
      </CardHeader>
      {section.stimulus && (
        <CardContent className="border-b pb-5">
          <div className="whitespace-pre-wrap rounded-md bg-muted/40 p-4 text-sm leading-7">
            {showPinyin ? section.stimulus : hideCourseAssessmentPinyin(section.stimulus)}
          </div>
        </CardContent>
      )}
      <CardContent className="space-y-5 pt-5">
        {section.questions.map((question, questionIndex) => (
          <AssessmentQuestion
            key={question.id}
            question={question}
            questionNumber={firstQuestionNumber + questionIndex}
            answer={answers[question.id]}
            onChange={(value) => updateAnswer(question.id, value)}
            disabled={disabled}
            showResults={showResults}
            showAnswers={showAnswers}
            showExplanations={showExplanations}
            showPinyin={showPinyin}
          />
        ))}
      </CardContent>
    </Card>
  );
}

function AssessmentQuestion({
  question,
  questionNumber,
  answer,
  onChange,
  disabled,
  showResults,
  showAnswers,
  showExplanations,
  showPinyin,
}: {
  question: StudentAssessmentQuestion;
  questionNumber: number;
  answer: CourseAssessmentAnswerValue | undefined;
  onChange: (value: CourseAssessmentAnswerValue) => void;
  disabled: boolean;
  showResults: boolean;
  showAnswers: boolean;
  showExplanations: boolean;
  showPinyin: boolean;
}) {
  const payload = question.payload;
  const answerArray = Array.isArray(answer) ? answer : [];
  const answerText = typeof answer === "string" ? answer : "";
  const isChoice = ["SINGLE_CHOICE", "TRUE_FALSE", "LISTENING"].includes(question.type);
  const isMultiple = question.type === "MULTIPLE_CHOICE";
  const hasCorrectChoice = payload.options.some((option) => option.isCorrect);
  const promptIsAboutPinyin = /pinyin|phiên âm/i.test(question.prompt);
  const usedTokenCounts = new Map<string, number>();
  answerArray.forEach((token) => usedTokenCounts.set(token, (usedTokenCounts.get(token) ?? 0) + 1));
  const displayedTokenCounts = new Map<string, number>();
  const remainingTokens = payload.displayTokens.filter((token) => {
    const shown = displayedTokenCounts.get(token) ?? 0;
    displayedTokenCounts.set(token, shown + 1);
    const availableCount = payload.displayTokens.filter((candidate) => candidate === token).length;
    return shown < availableCount - (usedTokenCounts.get(token) ?? 0);
  });

  const choiceStatus = (option: { content: string; isCorrect: boolean }) => {
    const selected = isMultiple ? answerArray.includes(option.content) : answerText === option.content;
    if (!showResults || !showAnswers) return selected ? "selected" : "default";
    if (option.isCorrect) return "correct";
    if (selected) return "incorrect";
    return "default";
  };
  const displayedOptionContent = (content: string) => {
    if (showPinyin) return content;
    const optionLabel = content.match(/^([A-Z][.)、]\s*)/i)?.[0];
    if (promptIsAboutPinyin && optionLabel) {
      const optionText = content.slice(optionLabel.length);
      if (!hideCourseAssessmentPinyin(optionText, { hideStandalonePinyin: true })) return optionLabel;
    }
    return hideCourseAssessmentPinyin(content);
  };
  const displayedPrompt = formatCourseAssessmentQuestionPrompt(question.prompt, questionNumber);

  return (
    <fieldset className="space-y-3 border-b pb-5 last:border-0 last:pb-0" disabled={disabled}>
      <legend className="mb-3 block w-full">
        <span className="font-medium">
          {showPinyin
            ? displayedPrompt
            : hideCourseAssessmentPinyin(displayedPrompt, { hideRomanizedLines: question.type === "PINYIN_FILL" })}
        </span>
        <span className="ml-2 text-xs text-muted-foreground">{question.points} điểm</span>
        {!question.required && <span className="ml-2 text-xs text-muted-foreground">Không bắt buộc</span>}
      </legend>

      {payload.audioUrl && (
        <div className="flex items-center gap-2">
          <Headphones className="h-4 w-4 text-muted-foreground" />
          <audio controls preload="none" src={payload.audioUrl} className="max-w-full" aria-label="Âm thanh câu hỏi" />
        </div>
      )}

      {(isChoice || isMultiple) && (
        <div className="space-y-2">
          {payload.options.map((option, optionIndex) => {
            const status = choiceStatus(option);
            return (
              <label
                key={`${question.id}-${optionIndex}`}
                className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm transition-colors ${
                  status === "correct" ? "border-emerald-500/60 bg-emerald-500/5" :
                    status === "incorrect" ? "border-destructive/50 bg-destructive/5" : "hover:bg-muted/40"
                }`}
              >
                <input
                  type={isMultiple ? "checkbox" : "radio"}
                  name={`question-${question.id}`}
                  value={option.content}
                  checked={isMultiple ? answerArray.includes(option.content) : answerText === option.content}
                  disabled={disabled || showResults}
                  onChange={(event) => {
                    if (isMultiple) {
                      onChange(event.target.checked
                        ? [...answerArray, option.content]
                        : answerArray.filter((item) => item !== option.content));
                    } else {
                      onChange(option.content);
                    }
                  }}
                  className="mt-0.5 accent-primary"
                />
                <span className="flex-1">{displayedOptionContent(option.content)}</span>
                {status === "correct" && <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-label="Đáp án đúng" />}
                {status === "incorrect" && <X className="h-4 w-4 shrink-0 text-destructive" aria-label="Lựa chọn chưa đúng" />}
              </label>
            );
          })}
          {showResults && showAnswers && !hasCorrectChoice && (
            <p className="text-sm text-amber-700 dark:text-amber-300">Câu này đang chờ giáo viên chấm.</p>
          )}
        </div>
      )}

      {question.type === "ORDERING" && (
        <div className="space-y-3">
          <div className="flex min-h-11 flex-wrap gap-2 rounded-md border border-dashed p-2" aria-label="Các từ đã chọn theo thứ tự">
            {answerArray.map((token, index) => {
              const displayedToken = showPinyin ? token : hideCourseAssessmentPinyin(token);
              return (
                <div key={`${question.id}-selected-${index}`} className="flex items-center gap-1 rounded bg-muted px-2 py-1 text-sm">
                  <span>{displayedToken}</span>
                  {!showResults && (
                    <>
                      <button
                        type="button"
                        className="rounded p-1 text-muted-foreground hover:bg-background disabled:opacity-40"
                        disabled={disabled || index === 0}
                        aria-label={`Di chuyển ${displayedToken} lên`}
                        onClick={() => {
                          const next = [...answerArray];
                          [next[index - 1], next[index]] = [next[index], next[index - 1]];
                          onChange(next);
                        }}
                      ><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button
                        type="button"
                        className="rounded p-1 text-muted-foreground hover:bg-background disabled:opacity-40"
                        disabled={disabled || index === answerArray.length - 1}
                        aria-label={`Di chuyển ${displayedToken} xuống`}
                        onClick={() => {
                          const next = [...answerArray];
                          [next[index + 1], next[index]] = [next[index], next[index + 1]];
                          onChange(next);
                        }}
                      ><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button
                        type="button"
                        className="rounded p-1 text-muted-foreground hover:bg-background"
                        disabled={disabled}
                        aria-label={`Bỏ ${displayedToken}`}
                        onClick={() => onChange(answerArray.filter((_, itemIndex) => itemIndex !== index))}
                      ><X className="h-3.5 w-3.5" /></button>
                    </>
                  )}
                </div>
              );
            })}
            {answerArray.length === 0 && <span className="px-1 text-sm text-muted-foreground">Chọn các từ bên dưới rồi sắp xếp.</span>}
          </div>
          {!showResults && (
            <div className="flex flex-wrap gap-2">
              {remainingTokens.map((token, index) => (
                <Button
                  key={`${question.id}-token-${index}`}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => onChange([...answerArray, token])}
                >{showPinyin ? token : hideCourseAssessmentPinyin(token)}</Button>
              ))}
            </div>
          )}
          {showResults && showAnswers && payload.orderedTokens.length > 0 && (
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              Đáp án: {payload.orderedTokens.map((token) => showPinyin ? token : hideCourseAssessmentPinyin(token)).join(" ")}
            </p>
          )}
        </div>
      )}

      {["TRANSLATION_ZH_VI", "TRANSLATION_VI_ZH", "PINYIN_FILL", "ESSAY"].includes(question.type) && (
        <div className="space-y-2">
          {showPinyin && question.type === "PINYIN_FILL" && payload.pinyinHint && (
            <p className="text-sm text-muted-foreground">Pinyin gợi ý: {payload.pinyinHint}</p>
          )}
          <textarea
            value={answerText}
            maxLength={20000}
            rows={question.type === "ESSAY" ? 7 : 3}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled || showResults}
            aria-label={`Câu trả lời ${questionNumber}`}
            className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
            placeholder={question.type === "ESSAY" ? "Nhập câu trả lời của bạn…" : "Nhập câu trả lời…"}
          />
          {!showResults && question.type === "ESSAY" && (
            <p className="text-xs text-muted-foreground">{answerText.length} / 20.000 ký tự</p>
          )}
          {showResults && showAnswers && question.type !== "ESSAY" && (
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              Đáp án tham khảo: {showPinyin
                ? payload.answerKey || payload.acceptedAnswers.join(" / ") || "Giáo viên sẽ chấm câu này."
                : hideCourseAssessmentPinyin(payload.answerKey || payload.acceptedAnswers.join(" / ") || "Giáo viên sẽ chấm câu này.")}
            </p>
          )}
        </div>
      )}

      {showResults && showExplanations && question.explanation && (
        <p className="rounded-md bg-muted/40 p-3 text-sm leading-6">
          <span className="font-medium">Giải thích: </span>
          {showPinyin ? question.explanation : hideCourseAssessmentPinyin(question.explanation)}
        </p>
      )}

      {showResults && question.teacherGrade && (
        <div className="rounded-md border bg-primary/5 p-3 text-sm leading-6">
          {question.teacherGrade.score !== null && (
            <p className="font-medium">Điểm giáo viên: {question.teacherGrade.score}/{question.points}</p>
          )}
          {question.teacherGrade.feedback && (
            <p className={question.teacherGrade.score !== null ? "mt-1 whitespace-pre-wrap" : "whitespace-pre-wrap"}>
              <span className="font-medium">Nhận xét của giáo viên: </span>
              {showPinyin ? question.teacherGrade.feedback : hideCourseAssessmentPinyin(question.teacherGrade.feedback)}
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
