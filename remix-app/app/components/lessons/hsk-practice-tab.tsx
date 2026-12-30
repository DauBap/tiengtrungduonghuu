import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clipboard,
  LoaderCircle,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "~/components/ui/button";
import { usePinyinVisibility } from "~/components/lessons/lesson-pinyin-visibility";
import {
  getHskPracticeTabState,
  getHskPracticeSlotFeedback,
  getHskPracticeOptions,
  getHskPracticePrompt,
  hskPracticeSubmissionViewSchema,
  type HskPracticeItem,
  type HskPracticeLesson,
  type HskPracticeProgress,
  type HskPracticeSubmissionView,
} from "~/lib/hsk-practice";
import type { LessonTabProgressState } from "./lesson-tabs";

interface HskPracticeTabData {
  level: number;
  index: number;
  lesson: HskPracticeLesson;
  pinyin: Record<string, string>;
  progress: HskPracticeProgress;
  submissions: HskPracticeSubmissionView[];
}

interface HskPracticeTabProps {
  courseId: string;
  lessonId: string;
  data: HskPracticeTabData;
  onStatusChange: (status: LessonTabProgressState) => void;
}

interface AnswerSlot {
  id: string;
  has: (value: string | undefined) => boolean;
  correct: (value: string | undefined) => boolean;
}

type SaveStatus = "saved" | "saving" | "error";

function isHanCharacter(character: string) {
  return /[\u4e00-\u9fff]/.test(character);
}

function renderPinyinText(
  text: string,
  pinyin: Record<string, string>,
  showPinyin: boolean,
  tokens = showPinyin ? pinyin[text]?.split(" ") ?? [] : [],
  cursor = { index: 0 },
) {
  return Array.from(text).map((character, index) => {
    if (!isHanCharacter(character)) {
      return <Fragment key={`${character}-${index}`}>{character}</Fragment>;
    }

    const syllable = tokens[cursor.index];
    cursor.index += 1;
    return syllable
      ? <ruby key={`${character}-${index}`}>{character}<rt>{syllable}</rt></ruby>
      : <Fragment key={`${character}-${index}`}>{character}</Fragment>;
  });
}

function acceptedAnswers(item: HskPracticeItem) {
  if (!Array.isArray(item.a)) return [];
  return item.a.map((slot) => {
    if (!Array.isArray(slot)) throw new Error("HSK fill-in answer data is invalid.");
    return slot.map((answer) => {
      if (typeof answer !== "string") throw new Error("HSK fill-in answer data is invalid.");
      return answer;
    });
  });
}

function orderedWords(item: HskPracticeItem, answer: string) {
  const words = item.w ?? [];
  return answer
    ? answer.split(",").map((index) => words[Number(index)] ?? "").join("")
    : "";
}

function buildAnswerSlots(lesson: HskPracticeLesson): AnswerSlot[] {
  const slots: AnswerSlot[] = [];
  lesson.s.forEach((section, sectionIndex) => {
    section.items.forEach((item, itemIndex) => {
      if (section.t === "mc" || section.t === "nghe") {
        const id = `${sectionIndex}-${itemIndex}-0`;
        const expected = typeof item.a === "number" ? String(item.a) : "";
        slots.push({
          id,
          has: (value) => value != null && value !== "",
          correct: (value) => value === expected,
        });
      } else if (section.t === "sel") {
        acceptedAnswers(item).forEach((answers, slotIndex) => {
          const id = `${sectionIndex}-${itemIndex}-${slotIndex}`;
          slots.push({
            id,
            has: (value) => Boolean(value),
            correct: (value) => value != null && answers.includes(value),
          });
        });
      } else if (section.t === "ord") {
        const id = `${sectionIndex}-${itemIndex}-0`;
        const expected = Array.isArray(item.ok) ? item.ok : [];
        slots.push({
          id,
          has: (value) => Boolean(value) && value!.split(",").length === (item.w?.length ?? 0),
          correct: (value) => value != null && expected.includes(orderedWords(item, value)),
        });
      }
    });
  });
  return slots;
}

function scoreLesson(slots: AnswerSlot[], answers: Record<string, string>) {
  const correct = slots.filter((slot) => slot.correct(answers[slot.id])).length;
  const answered = slots.filter((slot) => slot.has(answers[slot.id])).length;
  return { correct, answered, total: slots.length };
}

function renderQuestionWithBlanks(
  text: string,
  pinyin: Record<string, string>,
  showPinyin: boolean,
  renderBlank: (index: number) => React.ReactNode,
) {
  const tokens = showPinyin ? pinyin[text]?.split(" ") ?? [] : [];
  const cursor = { index: 0 };
  let blankIndex = 0;
  return text.split(/(\{B\})/g).map((part, index) => part === "{B}"
    ? <Fragment key={`blank-${index}`}>{renderBlank(blankIndex++)}</Fragment>
    : <Fragment key={`text-${index}`}>{renderPinyinText(part, pinyin, showPinyin, tokens, cursor)}</Fragment>);
}

function getWordsFromOrder(item: HskPracticeItem, answer: string) {
  return answer ? answer.split(",").filter(Boolean).map(Number) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function HskPracticeTab({
  courseId,
  lessonId,
  data,
  onStatusChange,
}: HskPracticeTabProps) {
  const [progress, setProgress] = useState(data.progress);
  const [submissions, setSubmissions] = useState(data.submissions);
  const [submittingSectionIndex, setSubmittingSectionIndex] = useState<number | null>(null);
  const progressRef = useRef(progress);
  const saveQueueRef = useRef(Promise.resolve());
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revisionRef = useRef(0);
  const mountedRef = useRef(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [message, setMessage] = useState("");
  const [confirmGrade, setConfirmGrade] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [visibleTranscripts, setVisibleTranscripts] = useState<Record<number, boolean>>({});

  const lessonKey = String(data.index);
  const lessonProgress = progress.l[lessonKey] ?? { a: {}, done: false };
  const answers = lessonProgress.a;
  const slots = useMemo(() => buildAnswerSlots(data.lesson), [data.lesson]);
  const score = scoreLesson(slots, answers);
  const savedScore = score.total > 0 ? Math.round((score.correct / score.total) * 1000) / 10 : 0;
  const showPinyin = usePinyinVisibility();

  useEffect(() => setSubmissions(data.submissions), [data.submissions]);

  const queueSave = useCallback((snapshot: HskPracticeProgress, keepalive: boolean, revision: number) => {
    saveQueueRef.current = saveQueueRef.current.then(async () => {
      try {
        const response = await fetch("/api/student/hsk-practice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ courseId, lessonId, progress: snapshot }),
          keepalive,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const result: unknown = await response.json();
        if (typeof result !== "object" || result === null || !("success" in result) || result.success !== true) {
          throw new Error(`Lưu tiến độ luyện tập HSK ${data.level} không thành công.`);
        }
        if (mountedRef.current && revision === revisionRef.current) setSaveStatus("saved");
      } catch (error) {
        console.error(`Could not save HSK ${data.level} practice progress:`, error);
        if (mountedRef.current && revision === revisionRef.current) setSaveStatus("error");
      }
    });
  }, [courseId, data.level, lessonId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        queueSave(progressRef.current, true, revisionRef.current);
      }
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, [queueSave]);

  const updateProgress = useCallback((update: (current: HskPracticeProgress) => HskPracticeProgress) => {
    const next = update(progressRef.current);
    progressRef.current = next;
    setProgress(next);
    onStatusChange(getHskPracticeTabState(next, data.index));
    const revision = ++revisionRef.current;
    setSaveStatus("saving");
    setMessage("");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      queueSave(next, false, revision);
    }, 500);
  }, [data.index, onStatusChange, queueSave]);

  const updateAnswers = (changes: Record<string, string>) => {
    updateProgress((current) => {
      const currentLesson = current.l[lessonKey] ?? { a: {}, done: false };
      return {
        ...current,
        cur: data.index,
        l: {
          ...current.l,
          [lessonKey]: { ...currentLesson, a: { ...currentLesson.a, ...changes } },
        },
      };
    });
    setConfirmGrade(false);
  };

  const submitWrittenSection = async (sectionIndex: number) => {
    const section = data.lesson.s[sectionIndex];
    if (!section || section.t !== "qa") return;
    const sectionAnswers = section.items.map((_, itemIndex) =>
      (answers[`${sectionIndex}-${itemIndex}-t`] ?? "").trim()
    );
    const missingAnswerIndex = sectionAnswers.findIndex((answer) => !answer);
    if (missingAnswerIndex >= 0) {
      setMessage(`Hãy trả lời câu ${missingAnswerIndex + 1} trước khi nộp.`);
      return;
    }

    setSubmittingSectionIndex(sectionIndex);
    setMessage("");
    try {
      const response = await fetch("/api/student/hsk-practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: "submit-written",
          courseId,
          lessonId,
          sectionIndex,
          answers: sectionAnswers,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const errorMessage = isRecord(result) && typeof result.error === "string"
          ? result.error
          : "Không nộp được phần tự luận. Vui lòng thử lại.";
        throw new Error(errorMessage);
      }
      if (!isRecord(result) || result.success !== true) {
        throw new Error("Không nhận được xác nhận nộp bài.");
      }
      const parsedSubmission = hskPracticeSubmissionViewSchema.safeParse(result.submission);
      if (!parsedSubmission.success) {
        throw new Error("Phản hồi bài nộp không hợp lệ.");
      }
      setSubmissions((current) => [
        parsedSubmission.data,
        ...current.filter((submission) => submission.sectionIndex !== sectionIndex),
      ]);
      setMessage("Đã nộp phần tự luận. Giáo viên sẽ chấm và gửi kết quả cho bạn.");
    } catch (error) {
      console.error("Could not submit HSK written answers:", error);
      setMessage(error instanceof Error ? error.message : "Không nộp được phần tự luận. Vui lòng thử lại.");
    } finally {
      setSubmittingSectionIndex(null);
    }
  };

  const speakLines = (lines: [string, string][]) => {
    if (!("speechSynthesis" in window)) {
      setMessage("Thiết bị chưa hỗ trợ đọc tiếng Trung.");
      return;
    }
    window.speechSynthesis.cancel();
    for (const [, text] of lines) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "zh-CN";
      utterance.rate = 0.82;
      window.speechSynthesis.speak(utterance);
    }
  };

  const speakWord = (word: string) => speakLines([["", word]]);

  const grade = () => {
    if (score.answered < score.total && !confirmGrade) {
      setConfirmGrade(true);
      setMessage(`Còn ${score.total - score.answered} chỗ chưa làm; các chỗ này sẽ tính là sai.`);
      return;
    }
    updateProgress((current) => {
      const currentLesson = current.l[lessonKey] ?? { a: {}, done: false };
      return {
        ...current,
        cur: data.index,
        l: { ...current.l, [lessonKey]: { ...currentLesson, done: true } },
      };
    });
    setConfirmGrade(false);
    setMessage("Đã chấm xong bài.");
  };

  const redoWrongAnswers = () => {
    const nextAnswers = { ...answers };
    for (const slot of slots) {
      if (!slot.correct(answers[slot.id])) delete nextAnswers[slot.id];
    }
    updateProgress((current) => ({
      ...current,
      cur: data.index,
      l: {
        ...current.l,
        [lessonKey]: { a: nextAnswers, done: false },
      },
    }));
    setMessage("Đã xóa các câu sai để bạn làm lại.");
  };

  const resetLesson = () => {
    if (!resetArmed) {
      setResetArmed(true);
      setMessage("Bấm lại để xóa toàn bộ câu trả lời của bài này.");
      resetTimerRef.current = setTimeout(() => setResetArmed(false), 4_000);
      return;
    }
    setResetArmed(false);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    updateProgress((current) => {
      const nextLessons = { ...current.l };
      delete nextLessons[lessonKey];
      return { ...current, cur: data.index, l: nextLessons };
    });
    setConfirmGrade(false);
    setMessage("Đã đặt lại bài tập.");
  };

  const retrySave = () => {
    const revision = ++revisionRef.current;
    setSaveStatus("saving");
    queueSave(progressRef.current, false, revision);
  };

  const copyResult = async () => {
    const lines = [
      `HSK ${data.level}, bài ${data.index + 1}: ${data.lesson.t}`,
      `Điểm: ${savedScore.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% (${score.correct}/${score.total})`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setMessage("Đã sao chép kết quả.");
    } catch (error) {
      console.error("Could not copy HSK practice result:", error);
      setMessage("Không sao chép được. Hãy thử cấp quyền clipboard cho trình duyệt.");
    }
  };

  return (
    <section className="mx-auto max-w-6xl space-y-5 rounded-lg border bg-card p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div className="min-w-0">
          <h2 className="text-xl font-semibold">Luyện tập · Bài {data.index + 1}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{data.lesson.vi}</p>
          <p className="mt-2 text-sm" aria-live="polite">
            Đã làm {score.answered}/{score.total} chỗ
            {lessonProgress.done && (
              <span className="ml-2 font-semibold text-primary">
                · {savedScore.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex min-h-10 items-center gap-1.5 text-xs text-muted-foreground" role="status" aria-live="polite">
            {saveStatus === "saving" && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saveStatus === "saved" ? "Đã lưu tiến độ" : saveStatus === "saving" ? "Đang lưu…" : "Chưa lưu được"}
          </span>
          {saveStatus === "error" && (
            <Button type="button" variant="outline" className="min-h-11" onClick={retrySave}>
              Thử lưu lại
            </Button>
          )}
          {lessonProgress.done && (
            <Button type="button" variant="outline" className="min-h-11" onClick={copyResult}>
              <Clipboard className="mr-2 h-4 w-4" aria-hidden="true" />Sao chép kết quả
            </Button>
          )}
        </div>
      </header>

      <details className="rounded-md border">
        <summary className="cursor-pointer px-4 py-3 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Ôn từ mới · bấm vào từ để nghe
        </summary>
        <ul className="grid gap-x-6 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.lesson.V.map(([word, pinyin, meaning]) => (
            <li key={word} className="border-t py-2">
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => speakWord(word)}
                aria-label={`Nghe ${word}, ${pinyin}`}
              >
                <Volume2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="text-lg font-semibold">{word}</span>
                <span className="text-sm text-muted-foreground">{pinyin} · {meaning}</span>
              </button>
            </li>
          ))}
        </ul>
      </details>

      {data.lesson.s.map((section, sectionIndex) => {
        const submission = submissions.find((item) => item.sectionIndex === sectionIndex);
        return (
          <section key={`${sectionIndex}-${section.h}`} className="space-y-3 border-b pb-5 last:border-0">
          {section.g === 1 && (
            <h3 className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">
              Bài tập tổng hợp
            </h3>
          )}
          <h3 className="text-lg font-semibold">{section.h}</h3>

          {section.t === "nghe" && section.d && (
            <div className="space-y-3 rounded-md bg-muted/40 p-3">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="min-h-11" onClick={() => speakLines(section.d!)}>
                  <Volume2 className="mr-2 h-4 w-4" aria-hidden="true" />Nghe hội thoại
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setVisibleTranscripts((current) => ({ ...current, [sectionIndex]: !current[sectionIndex] }))}
                >
                  {visibleTranscripts[sectionIndex] ? "Ẩn lời thoại" : "Xem lời thoại"}
                </Button>
              </div>
              {visibleTranscripts[sectionIndex] && (
                <div className="space-y-1 text-sm">
                  {section.d.map(([speaker, text], index) => (
                    <p key={`${speaker}-${index}`}>
                      <strong>{speaker}：</strong>
                      {renderPinyinText(text, data.pinyin, showPinyin)}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {section.t === "sel" && section.bank && section.bank.length > 0 && (
            <div className="flex flex-wrap gap-2 rounded-md bg-muted/40 p-3" aria-label="Ngân hàng từ">
              {section.bank.map((word, index) => (
                <span key={`${word}-${index}`} className="rounded border bg-background px-2 py-1 text-sm">
                  {section.abc ? `${"ABCDEFG"[index]}. ` : ""}{renderPinyinText(word, data.pinyin, showPinyin)}
                </span>
              ))}
            </div>
          )}

          <div className={section.pics || section.big ? "grid gap-3 sm:grid-cols-2" : "space-y-3"}>
            {section.items.map((item, itemIndex) => {
              const answerId = `${sectionIndex}-${itemIndex}-0`;
              const selected = answers[answerId] ?? "";
              const questionNumber = itemIndex + 1;
              const feedback = getHskPracticeSlotFeedback(section, item, 0, selected);
              const prompt = getHskPracticePrompt(item);
              const options = getHskPracticeOptions(section, item);
              const imageOrCue = item.img
                ? <img src={item.img} alt={item.alt ?? item.vi ?? ""} className="mb-2 h-auto max-w-full rounded-md" loading="lazy" />
                : item.cue
                  ? <div className="mb-2 text-3xl font-semibold" aria-label={item.vi ?? item.cue}>{item.cue.startsWith("C") ? item.cue.slice(1) : item.cue}</div>
                  : null;

              return (
                <article key={`${sectionIndex}-${itemIndex}`} className="min-w-0 border-b pb-3 last:border-0">
                  <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2">
                    <span className="pt-1 text-sm text-muted-foreground">{questionNumber}.</span>
                    <div className="min-w-0 space-y-2">
                      {imageOrCue}
                      {prompt && (
                        <p className="text-base leading-8">
                          {prompt.showPinyin
                            ? section.t === "sel" && options.length > 0
                              ? renderQuestionWithBlanks(prompt.text, data.pinyin, showPinyin, (slotIndex) => {
                                const id = `${sectionIndex}-${itemIndex}-${slotIndex}`;
                                const value = answers[id] ?? "";
                                const feedback = getHskPracticeSlotFeedback(section, item, slotIndex, value);
                                return (
                                  <Fragment key={id}>
                                    <select
                                      aria-label={`Câu ${questionNumber}, chỗ trống ${slotIndex + 1}`}
                                      value={value}
                                      disabled={lessonProgress.done}
                                      onChange={(event) => updateAnswers({ [id]: event.target.value })}
                                      className={`mx-1 min-h-10 max-w-full border-0 border-b-2 bg-primary/5 px-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-100 ${
                                        feedback
                                          ? feedback.correct
                                            ? "border-emerald-600 text-emerald-800 dark:text-emerald-300"
                                            : "border-destructive text-destructive"
                                          : "border-primary"
                                      }`}
                                    >
                                      <option value="">Chọn từ</option>
                                      {options.map((option, optionIndex) => (
                                        <option key={`${option}-${optionIndex}`} value={option}>
                                          {section.abc ? `${"ABCDEFG"[optionIndex]}. ` : ""}{option}
                                        </option>
                                      ))}
                                    </select>
                                    {feedback && (
                                      <span className={feedback.correct ? "text-sm font-medium text-emerald-700 dark:text-emerald-300" : "text-sm font-medium text-destructive"} role="status">
                                        {feedback.correct ? "Đúng" : `Sai · Đáp án: ${feedback.expectedAnswer}`}
                                      </span>
                                    )}
                                  </Fragment>
                                );
                              })
                              : renderQuestionWithBlanks(prompt.text, data.pinyin, showPinyin, () => (
                                <span className="mx-1 inline-block min-w-16 border-b-2 border-primary align-baseline" aria-label="Chỗ trống" />
                              ))
                            : prompt.text}
                          {prompt.supportingText && (
                            <span className="ml-2">{prompt.supportingText}</span>
                          )}
                        </p>
                      )}

                      {(section.t === "mc" || section.t === "nghe") && item.o && (
                        <fieldset disabled={lessonProgress.done} className="grid gap-2 sm:grid-cols-2">
                          <legend className="sr-only">{`Câu ${questionNumber}`}</legend>
                          {item.o.map((option, optionIndex) => {
                        const correct = feedback !== null && typeof item.a === "number" && optionIndex === item.a;
                            const chosen = selected === String(optionIndex);
                            return (
                              <label
                                key={`${option}-${optionIndex}`}
                                className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-md border p-2 text-sm focus-within:ring-2 focus-within:ring-ring ${
                              correct ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300" :
                              feedback && chosen ? "border-destructive bg-destructive/5 text-destructive" :
                                  "border-transparent hover:bg-muted/60"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={answerId}
                                  value={optionIndex}
                                  checked={chosen}
                                  onChange={() => updateAnswers({ [answerId]: String(optionIndex) })}
                                  className="mt-1 h-4 w-4 accent-primary"
                                />
                                <span>{String.fromCharCode(65 + optionIndex)}. {renderPinyinText(option, data.pinyin, showPinyin)}</span>
                              </label>
                            );
                          })}
                        </fieldset>
                      )}
                      {(section.t === "mc" || section.t === "nghe") && feedback && (
                        <p role="status" className={`text-sm font-medium ${
                          feedback.correct ? "text-emerald-700 dark:text-emerald-300" : "text-destructive"
                        }`}>
                          {feedback.correct
                            ? "Chính xác"
                            : `Chưa đúng · Đáp án ${String.fromCharCode(65 + Number(item.a))}`}
                        </p>
                      )}

                      {section.t === "ord" && item.w && (
                        <div className="space-y-2">
                          <div className="flex min-h-12 flex-wrap items-center gap-2 border-b-2 border-primary pb-2" aria-label="Câu đã sắp xếp">
                            {getWordsFromOrder(item, selected).map((wordIndex, answerIndex) => (
                              <Button
                                key={`${wordIndex}-${answerIndex}`}
                                type="button"
                                variant="secondary"
                                className="min-h-11"
                                disabled={lessonProgress.done}
                                aria-label={`Bỏ từ ${item.w?.[wordIndex] ?? ""}`}
                                onClick={() => {
                                  const words = getWordsFromOrder(item, selected).filter((_, index) => index !== answerIndex);
                                  updateAnswers({ [answerId]: words.join(",") });
                                }}
                              >
                                {renderPinyinText(item.w?.[wordIndex] ?? "", data.pinyin, showPinyin)}
                              </Button>
                            ))}
                            {getWordsFromOrder(item, selected).length === 0 && (
                              <span className="text-sm text-muted-foreground">{item.vi ?? "Chọn các từ theo đúng thứ tự."}</span>
                            )}
                          </div>
                          {!lessonProgress.done && (
                            <div className="flex flex-wrap gap-2">
                              {item.w.map((word, wordIndex) => {
                                const used = getWordsFromOrder(item, selected).includes(wordIndex);
                                return used ? null : (
                                  <Button
                                    key={`${word}-${wordIndex}`}
                                    type="button"
                                    variant="outline"
                                    className="min-h-11"
                                    onClick={() => updateAnswers({
                                      [answerId]: [...getWordsFromOrder(item, selected), wordIndex].join(","),
                                    })}
                                  >
                                    {renderPinyinText(word, data.pinyin, showPinyin)}
                                  </Button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                      {section.t === "ord" && feedback && (
                        <p role="status" className={`text-sm font-medium ${
                          feedback.correct ? "text-emerald-700 dark:text-emerald-300" : "text-destructive"
                        }`}>
                          {feedback.correct
                            ? "Chính xác"
                            : `Chưa đúng · Đáp án: ${feedback.expectedAnswer}`}
                        </p>
                      )}

                      {section.t === "qa" && (
                        <>
                          <label
                            htmlFor={`hsk-answer-${sectionIndex}-${itemIndex}`}
                            className="block text-sm font-medium"
                          >
                            Câu trả lời
                          </label>
                          <textarea
                            id={`hsk-answer-${sectionIndex}-${itemIndex}`}
                            aria-label={`Trả lời câu ${questionNumber}`}
                            value={submission?.status === "SUBMITTED"
                              ? submission.answers[itemIndex]?.answer ?? ""
                              : answers[`${sectionIndex}-${itemIndex}-t`] ?? ""}
                            readOnly={submission?.status === "SUBMITTED"}
                            onChange={(event) => updateAnswers({ [`${sectionIndex}-${itemIndex}-t`]: event.target.value })}
                            className="min-h-24 w-full resize-y rounded-md border bg-background p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          />
                        </>
                      )}

                      {section.t === "qa" && submission?.status === "GRADED" && (
                        <div className="space-y-1 rounded-md bg-muted/50 p-3 text-sm" role="status">
                          <p className="font-medium">
                            Giáo viên đánh giá: {submission.answers[itemIndex]?.teacherCorrect ? "Đúng" : "Cần chỉnh sửa"}
                          </p>
                          {submission.answers[itemIndex]?.teacherComment && (
                            <p>{submission.answers[itemIndex].teacherComment}</p>
                          )}
                          {item.m && <p className="text-muted-foreground">Đáp án tham khảo: {renderPinyinText(item.m, data.pinyin, showPinyin)}</p>}
                        </div>
                      )}

                      {lessonProgress.done && section.t !== "qa" && (
                        <div className="space-y-1 text-sm" role="status">
                            <>
                              {section.t === "sel" && (
                                <p className="font-medium text-primary">
                                  Đáp án: {acceptedAnswers(item).map((accepted, slotIndex) => (
                                    <Fragment key={slotIndex}>{slotIndex > 0 ? " · " : ""}{accepted[0]}</Fragment>
                                  ))}
                                </p>
                              )}
                              {section.t === "ord" && (
                                <p className="font-medium text-primary">
                                  Đáp án: {renderPinyinText(Array.isArray(item.ok) ? String(item.ok[0] ?? "") : "", data.pinyin, showPinyin)}
                                </p>
                              )}
                              {item.e && <p>{item.e}</p>}
                              {section.t === "mc" || section.t === "nghe" ? (
                                <span className={selected === String(item.a) ? "font-semibold text-emerald-700" : "font-semibold text-destructive"}>
                                  {selected === String(item.a) ? <Check className="mr-1 inline h-4 w-4" aria-hidden="true" /> : <X className="mr-1 inline h-4 w-4" aria-hidden="true" />}
                                  {selected === String(item.a) ? "Chính xác" : `Đáp án ${String.fromCharCode(65 + Number(item.a))}`}
                                </span>
                              ) : null}
                            </>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {section.t === "qa" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-muted/40 p-3">
              <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
                {submission?.status === "SUBMITTED"
                  ? "Đã nộp · Đang chờ giáo viên chấm"
                  : submission?.status === "GRADED"
                    ? `Đã chấm: ${submission.score ?? 0}/${submission.maxScore}${submission.teacherComment ? ` · ${submission.teacherComment}` : ""}`
                    : "Hoàn thành câu trả lời để gửi giáo viên chấm."}
              </p>
              {submission?.status !== "SUBMITTED" && (
                <Button
                  type="button"
                  className="min-h-11"
                  disabled={
                    submittingSectionIndex !== null
                    || section.items.some((_, itemIndex) => !(answers[`${sectionIndex}-${itemIndex}-t`] ?? "").trim())
                  }
                  onClick={() => submitWrittenSection(sectionIndex)}
                >
                  {submittingSectionIndex === sectionIndex
                    ? "Đang nộp..."
                    : submission?.status === "GRADED"
                      ? "Nộp lại phần tự luận"
                      : "Nộp phần tự luận"}
                </Button>
              )}
            </div>
          )}
          </section>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="min-h-6 text-sm text-muted-foreground" role="status" aria-live="polite">
          {message}
        </p>
        <div className="flex flex-wrap gap-2">
          {lessonProgress.done && score.correct < score.total && (
            <Button type="button" variant="outline" className="min-h-11" onClick={redoWrongAnswers}>
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />Làm lại câu sai
            </Button>
          )}
          <Button type="button" variant="outline" className="min-h-11" onClick={resetLesson}>
            <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
            {resetArmed ? "Bấm lại để đặt lại" : "Đặt lại bài"}
          </Button>
          {!lessonProgress.done && (
            <Button type="button" className="min-h-11" onClick={grade}>
              {confirmGrade ? "Vẫn chấm bài" : "Chấm bài"}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
