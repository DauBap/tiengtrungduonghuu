import { useEffect, useMemo, useRef, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import {
  Check,
  CheckCircle2,
  Brain,
  Search,
  Volume2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "~/components/layout/app-shell";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { prisma } from "~/lib/prisma.server";
import {
  getRadicalExamples,
  parseMasteredRadicalIds,
  RADICALS,
  RADICAL_CATEGORIES,
} from "~/lib/radicals";
import type { Radical, RadicalExample, RadicalVocabulary } from "~/lib/radicals";
import { speakChinese } from "~/lib/speech";
import { requireRole } from "~/lib/session.server";
import { cn } from "~/lib/utils";

const STORAGE_KEY = "dh_student_radicals_mastered";
type HskFilter = string | "all";
type StatusFilter = "all" | "mastered" | "unmastered";
type QuizState = {
  correctId: string;
  choices: Radical[];
  pickedId: string | null;
  score: number;
  answered: number;
};

function hskLabel(level: number, courseCode: string) {
  const levelLabel = level === 7 ? "HSK 7–9" : `HSK ${level}`;
  const version = courseCode.match(/-(2\.0|3\.0)$/)?.[1];
  return version ? `${levelLabel} · ${version}` : `${levelLabel} · ${courseCode}`;
}

function isSupportedHskCourseCode(code: string) {
  return /^HSK(?:[1-6]|7-9)-(?:2|3)\.0$/.test(code);
}

function shuffle<T>(items: T[]) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function createQuizQuestion(score = 0, answered = 0): QuizState {
  const [correct, ...choices] = shuffle(RADICALS).slice(0, 4);
  return {
    correctId: correct.id,
    choices: shuffle([correct, ...choices]),
    pickedId: null,
    score,
    answered,
  };
}

export function meta() {
  return [
    { title: "Bộ thủ chữ Hán | TIẾNG TRUNG DƯƠNG HỮU" },
    { name: "description", content: "Tra cứu bộ thủ và từ vựng HSK liên quan." },
  ];
}

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["student"]);
  const courses = await prisma.course.findMany({
    where: {
      status: "PUBLISHED",
      hskLevel: { gte: 1, lte: 7 },
      code: { startsWith: "HSK" },
    },
    orderBy: [{ hskLevel: "asc" }, { code: "asc" }],
    select: {
      code: true,
      hskLevel: true,
      lessons: {
        orderBy: { order: "asc" },
        select: {
          order: true,
          title: true,
          content: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              chinese: true,
              pinyin: true,
              translation: true,
              audioUrl: true,
            },
          },
        },
      },
    },
  });

  const vocabularyBySourceKey = new Map<string, RadicalVocabulary>();
  for (const course of courses.filter(({ code }) => isSupportedHskCourseCode(code))) {
    for (const lesson of course.lessons) {
      for (const word of lesson.content) {
        const key = `${course.code}:${lesson.order}:${word.chinese}:${word.pinyin.trim()}`;
        vocabularyBySourceKey.set(key, {
          ...word,
          hskLevel: course.hskLevel,
          courseCode: course.code,
          hskLabel: hskLabel(course.hskLevel, course.code),
          lesson: lesson.order,
          lessonTitle: lesson.title,
        });
      }
    }
  }

  const vocabulary = [...vocabularyBySourceKey.values()].sort((left, right) =>
    left.hskLevel - right.hskLevel
    || left.courseCode.localeCompare(right.courseCode)
    || left.lesson - right.lesson
    || left.chinese.localeCompare(right.chinese, "zh-CN"),
  );
  const levelByCourseCode = new Map<string, { value: string; label: string; wordCount: number }>();
  for (const word of vocabulary) {
    const level = levelByCourseCode.get(word.courseCode) ?? {
      value: word.courseCode,
      label: word.hskLabel,
      wordCount: 0,
    };
    level.wordCount += 1;
    levelByCourseCode.set(word.courseCode, level);
  }
  const levels = [...levelByCourseCode.values()];

  return {
    user,
    levels,
    vocabulary,
  };
}

export default function StudentRadicalsRoute() {
  const { user, levels, vocabulary } = useLoaderData<typeof loader>();
  const [category, setCategory] = useState<(typeof RADICAL_CATEGORIES)[number]["id"]>("all");
  const [search, setSearch] = useState("");
  const [strokeFilter, setStrokeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [hskFilter, setHskFilter] = useState<HskFilter>("all");
  const [selectedId, setSelectedId] = useState(RADICALS[0].id);
  const [masteredIds, setMasteredIds] = useState<Set<string>>(new Set());
  const [hydrated, setHydrated] = useState(false);
  const [studyMode, setStudyMode] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quiz, setQuiz] = useState<QuizState | null>(null);
  const quizDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      setMasteredIds(new Set(parseMasteredRadicalIds(saved)));
    } catch {
      toast.error("Không thể đọc tiến độ bộ thủ đã lưu trên thiết bị này.");
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...masteredIds]));
    } catch {
      toast.error("Không thể lưu tiến độ bộ thủ trên thiết bị này.");
    }
  }, [hydrated, masteredIds]);

  useEffect(() => {
    const dialog = quizDialogRef.current;
    if (!dialog) return;
    if (quizOpen && !dialog.open) dialog.showModal();
    if (!quizOpen && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [quizOpen]);

  const examplesByRadical = useMemo(
    () => new Map(RADICALS.map((radical) => [
      radical.id,
      getRadicalExamples(radical, vocabulary),
    ])),
    [vocabulary],
  );
  const normalizedSearch = search.trim().toLocaleLowerCase("vi");
  const visibleRadicals = RADICALS.filter((radical) => {
    if (category !== "all" && radical.category !== category) return false;
    if (strokeFilter !== "all") {
      const matchesStroke = strokeFilter === "5+"
        ? radical.strokes >= 5
        : radical.strokes === Number(strokeFilter);
      if (!matchesStroke) return false;
    }

    const isMastered = masteredIds.has(radical.id);
    if (statusFilter === "mastered" && !isMastered) return false;
    if (statusFilter === "unmastered" && isMastered) return false;

    if (normalizedSearch) {
      const examples = (examplesByRadical.get(radical.id) ?? [])
        .filter((example) => hskFilter === "all" || example.courseCode === hskFilter);
      const searchableContent = [
        radical.glyph,
        radical.variant,
        radical.name,
        radical.pinyin,
        radical.meaning,
        ...examples.flatMap((example) => [
          example.chinese,
          example.pinyin,
          example.translation,
        ]),
      ].join(" ").toLocaleLowerCase("vi");
      if (!searchableContent.includes(normalizedSearch)) return false;
    }

    return true;
  });
  const selectedRadical = visibleRadicals.find(({ id }) => id === selectedId)
    ?? visibleRadicals[0]
    ?? null;
  const selectedExamples = selectedRadical
    ? (examplesByRadical.get(selectedRadical.id) ?? []).filter((example) =>
      hskFilter === "all" || example.courseCode === hskFilter,
      )
    : [];
  const linkedVocabularyCount = new Set(
    RADICALS.flatMap((radical) => examplesByRadical.get(radical.id) ?? [])
    .filter((example) => hskFilter === "all" || example.courseCode === hskFilter)
      .map(({ id }) => id),
  ).size;
  const currentQuestion = RADICALS.find(({ id }) => id === quiz?.correctId) ?? null;

  function toggleMastered(id: string) {
    const wasMastered = masteredIds.has(id);
    setMasteredIds((current) => {
      const next = new Set(current);
      if (wasMastered) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    toast.success(wasMastered
      ? "Đã bỏ đánh dấu bộ thủ."
      : "Đã đánh dấu bộ thủ đã thuộc.");
  }

  function answerQuiz(id: string) {
    if (!quiz || quiz.pickedId) return;
    setQuiz({
      ...quiz,
      pickedId: id,
      score: quiz.score + Number(id === quiz.correctId),
      answered: quiz.answered + 1,
    });
  }

  function playChinese(text: string, audioUrl?: string | null) {
    speakChinese(text, audioUrl, { preferAudio: true });
  }

  return (
    <AppShell user={user}>
      <div className="mx-auto w-full max-w-[1400px] space-y-5">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">Menu Bộ thủ chữ Hán</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Tra nghĩa, nét viết và từ vựng HSK liên quan đến từng bộ thủ.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => {
              setQuiz(createQuizQuestion());
              setQuizOpen(true);
            }}>
              <Brain className="mr-2 h-4 w-4" aria-hidden="true" />
              Luyện nhận diện
            </Button>
            <Button
              type="button"
              variant={studyMode ? "secondary" : "default"}
              aria-pressed={studyMode}
              onClick={() => setStudyMode((current) => !current)}
            >
              {studyMode ? "Thoát tự kiểm tra" : "Chế độ tự kiểm tra"}
            </Button>
          </div>
        </header>

        <section aria-label="Tiến độ bộ thủ" className="grid grid-cols-2 divide-x divide-y rounded-lg border bg-card md:grid-cols-4 md:divide-y-0">
          {[
            { label: "Tổng bộ thủ", value: RADICALS.length },
            { label: "Đã ghi nhớ", value: masteredIds.size },
            { label: "Chưa thuộc", value: RADICALS.length - masteredIds.size },
            { label: "Từ vựng liên quan", value: linkedVocabularyCount },
          ].map((item) => (
            <div key={item.label} className="min-w-0 px-4 py-3.5 sm:px-5">
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{item.value}</p>
            </div>
          ))}
        </section>

        <section className="space-y-4 rounded-lg border bg-card p-4" aria-label="Lọc bộ thủ">
          <div className="space-y-2">
            <h2 className="text-sm font-medium">Cấp HSK</h2>
            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Lọc theo cấp HSK">
              <Button
                type="button"
                size="sm"
                variant={hskFilter === "all" ? "default" : "outline"}
                aria-pressed={hskFilter === "all"}
                onClick={() => setHskFilter("all")}
                className="shrink-0"
              >
                Tất cả HSK
              </Button>
              {levels.map((level) => (
                <Button
                  key={level.value}
                  type="button"
                  size="sm"
                  variant={hskFilter === level.value ? "default" : "outline"}
                  aria-pressed={hskFilter === level.value}
                  onClick={() => setHskFilter(level.value)}
                  className="shrink-0"
                >
                  {level.label}
                </Button>
              ))}
            </div>
            {levels.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Chưa có từ vựng HSK trong dữ liệu hiện tại.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Nhóm bộ thủ">
              {RADICAL_CATEGORIES.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  size="sm"
                  variant={category === item.id ? "secondary" : "ghost"}
                  aria-pressed={category === item.id}
                  onClick={() => setCategory(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative min-w-0 sm:w-64">
                <span className="sr-only">Tìm bộ thủ, nghĩa hoặc từ vựng HSK</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.currentTarget.value)}
                  placeholder="Tìm bộ thủ, nghĩa, từ vựng..."
                  className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
              <label>
                <span className="sr-only">Lọc theo số nét</span>
                <select
                  value={strokeFilter}
                  onChange={(event) => setStrokeFilter(event.currentTarget.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
                >
                  <option value="all">Tất cả số nét</option>
                  <option value="2">2 nét</option>
                  <option value="3">3 nét</option>
                  <option value="4">4 nét</option>
                  <option value="5+">5+ nét</option>
                </select>
              </label>
              <label>
                <span className="sr-only">Lọc theo trạng thái ghi nhớ</span>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.currentTarget.value as StatusFilter)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="mastered">Đã thuộc</option>
                  <option value="unmastered">Chưa thuộc</option>
                </select>
              </label>
            </div>
          </div>
        </section>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(340px,0.7fr)]">
          <section aria-labelledby="radical-list-title" className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="radical-list-title" className="text-sm font-medium">
                Bộ thủ <span className="text-muted-foreground">({visibleRadicals.length})</span>
              </h2>
              <p className="text-sm text-muted-foreground">Chọn một bộ để xem chi tiết</p>
            </div>

            {visibleRadicals.length === 0 ? (
              <div className="rounded-lg border border-dashed px-5 py-10 text-center">
                <p className="font-medium">Không tìm thấy bộ thủ phù hợp</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Thử xóa từ khóa hoặc điều chỉnh các bộ lọc.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
                {visibleRadicals.map((radical) => {
                  const isSelected = radical.id === selectedRadical?.id;
                  const isMastered = masteredIds.has(radical.id);
                  const examples = (examplesByRadical.get(radical.id) ?? []).filter((example) =>
                    hskFilter === "all" || example.courseCode === hskFilter,
                  );
                  return (
                    <article
                      key={radical.id}
                      className={cn(
                        "min-w-0 rounded-lg border bg-card p-3 transition-colors",
                        isSelected && "border-primary ring-1 ring-primary/20",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                          {radical.strokes} nét
                        </span>
                        <button
                          type="button"
                          aria-label={`${isMastered ? "Bỏ đánh dấu" : "Đánh dấu"} ${radical.name} đã thuộc`}
                          aria-pressed={isMastered}
                          onClick={() => toggleMastered(radical.id)}
                          className={cn(
                            "flex h-8 w-8 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isMastered
                              ? "border-success/30 bg-success/10 text-success"
                              : "border-input text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedId(radical.id)}
                        className="mt-2 flex min-h-32 w-full flex-col items-center justify-center rounded-md px-2 py-3 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="font-serif text-4xl leading-none">{radical.glyph}</span>
                        <span
                          aria-hidden={studyMode}
                          className={cn("mt-2 text-sm font-medium text-primary", studyMode && "select-none blur-sm")}
                        >
                          {radical.pinyin}
                        </span>
                        <span
                          aria-hidden={studyMode}
                          className={cn("mt-2 line-clamp-1 text-sm font-semibold", studyMode && "select-none blur-sm")}
                        >
                          {radical.name}
                        </span>
                        <span
                          aria-hidden={studyMode}
                          className={cn("mt-1 line-clamp-2 text-xs text-muted-foreground", studyMode && "select-none blur-sm")}
                        >
                          {radical.meaning}
                        </span>
                      </button>
                      <p className="border-t pt-2 text-center text-xs text-muted-foreground">
                        {examples.length} từ liên quan
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {selectedRadical && (
            <aside aria-labelledby="radical-detail-title" className="min-w-0 xl:sticky xl:top-6">
              <Card>
                <CardContent className="space-y-4 p-4 sm:p-5">
                  <div className="flex items-start gap-3 border-b pb-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-muted font-serif text-4xl">
                      {selectedRadical.glyph}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 id="radical-detail-title" className="text-base font-semibold">
                          {selectedRadical.name}
                        </h2>
                        <button
                          type="button"
                          onClick={() => playChinese(selectedRadical.pronunciation)}
                          aria-label={`Nghe cách đọc ${selectedRadical.name}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Biến thể: <span className="font-serif text-foreground">{selectedRadical.variant ?? "Chưa ghi nhận"}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">{selectedRadical.strokes} nét · {selectedRadical.pinyin}</p>
                    </div>
                  </div>

                  <section aria-labelledby="radical-meaning-title" className="space-y-2">
                    <h3 id="radical-meaning-title" className="text-sm font-medium">Ý nghĩa & mẹo ghi nhớ</h3>
                    <div className="rounded-md bg-muted/60 p-3">
                      <p className="text-sm font-medium">{selectedRadical.meaning}</p>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{selectedRadical.hint}</p>
                    </div>
                  </section>

                  <section aria-labelledby="radical-vocabulary-title" className="space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 id="radical-vocabulary-title" className="text-sm font-medium">
                        Từ vựng liên quan <span className="text-muted-foreground">({selectedExamples.length})</span>
                      </h3>
                      <span className="text-xs text-muted-foreground">Đọc phát âm</span>
                    </div>
                    {selectedExamples.length === 0 ? (
                      <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
                        Chưa có từ vựng liên quan ở cấp HSK này.
                      </p>
                    ) : (
                      <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                        {selectedExamples.map((example) => (
                          <VocabularyRow key={`${example.hskLevel}:${example.id}`} example={example} />
                        ))}
                      </ul>
                    )}
                  </section>

                  <Button
                    type="button"
                    variant={masteredIds.has(selectedRadical.id) ? "secondary" : "default"}
                    className="w-full"
                    onClick={() => toggleMastered(selectedRadical.id)}
                  >
                    {masteredIds.has(selectedRadical.id)
                      ? <><CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" />Đã thuộc bộ thủ này</>
                      : "Đánh dấu đã thuộc"}
                  </Button>
                </CardContent>
              </Card>
            </aside>
          )}
        </div>
      </div>

      <dialog
        ref={quizDialogRef}
        aria-labelledby="radical-quiz-title"
        onClose={() => setQuizOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setQuizOpen(false);
        }}
        className="m-auto max-h-[min(90dvh,720px)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-lg border bg-background p-0 text-foreground backdrop:bg-black/50"
      >
        {quiz && currentQuestion && (
          <div className="space-y-4 p-5">
            <div className="flex items-start justify-between gap-4 border-b pb-3">
              <div>
                <h2 id="radical-quiz-title" className="text-lg font-semibold">Luyện nhận diện bộ thủ</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Chọn ý nghĩa đúng của bộ thủ.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng bài luyện tập"
                onClick={() => setQuizOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
              <span>Điểm phiên này: <strong className="text-foreground">{quiz.score}/{quiz.answered}</strong></span>
              <span>{quiz.answered} câu đã làm</span>
            </div>
            <div className="rounded-lg bg-muted/60 py-6 text-center">
              <div className="font-serif text-5xl leading-none">{currentQuestion.glyph}</div>
              <p className="mt-2 text-sm text-muted-foreground">{currentQuestion.strokes} nét</p>
            </div>
            <div className="space-y-2">
              {quiz.choices.map((choice) => {
                const isCorrect = choice.id === quiz.correctId;
                const isPicked = choice.id === quiz.pickedId;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={quiz.pickedId !== null}
                    onClick={() => answerQuiz(choice.id)}
                    className={cn(
                      "flex min-h-12 w-full items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default",
                      quiz.pickedId === null && "hover:bg-muted",
                      quiz.pickedId !== null && isCorrect && "border-success bg-success/10 text-success",
                      quiz.pickedId !== null && isPicked && !isCorrect && "border-destructive bg-destructive/10 text-destructive",
                      quiz.pickedId !== null && !isCorrect && !isPicked && "text-muted-foreground",
                    )}
                  >
                    <span><strong>{choice.name}</strong>: {choice.meaning}</span>
                    {quiz.pickedId !== null && isCorrect && (
                      <span className="shrink-0 font-medium">Đúng</span>
                    )}
                    {quiz.pickedId !== null && isPicked && !isCorrect && (
                      <span className="shrink-0 font-medium">Chưa đúng</span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 border-t pt-3">
              <Button type="button" variant="outline" onClick={() => setQuizOpen(false)}>Đóng</Button>
              <Button
                type="button"
                onClick={() => setQuiz(createQuizQuestion(quiz.score, quiz.answered))}
              >
                Câu tiếp theo
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </AppShell>
  );
}

function VocabularyRow({ example }: { example: RadicalExample }) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-md border p-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted font-serif text-xl">
        {example.chinese}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-medium text-primary">{example.pinyin}</span>
          <span className="min-w-0 text-sm font-medium">{example.translation}</span>
        </div>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {example.hskLabel} · {example.lessonTitle} · Chữ liên hệ: {example.matchedCharacter}
        </p>
      </div>
      <button
        type="button"
        aria-label={`Nghe từ ${example.chinese}`}
        onClick={() => speakChinese(example.chinese, example.audioUrl, { preferAudio: true })}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Volume2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}
