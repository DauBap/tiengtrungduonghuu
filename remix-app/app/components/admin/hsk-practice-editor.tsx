import { useEffect, useMemo, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { Plus, Save, Trash2 } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import type { HskPracticeItem, HskPracticeLesson, HskPracticeSection } from "~/lib/hsk-practice";

interface HskPracticeEditorData {
  courseCode: string;
  lessonIndex: number;
  level: number;
  lesson: HskPracticeLesson;
  pinyin: Record<string, string>;
}

interface HskPracticeFetcherData {
  hskPracticeError?: string;
  hskPracticeSaved?: boolean;
}

const sectionTypeLabels = {
  mc: "Trắc nghiệm",
  sel: "Điền từ",
  ord: "Sắp xếp câu",
  qa: "Tự luận",
  nghe: "Nghe",
} as const;

function makeQuestion(type: HskPracticeSection["t"]): HskPracticeItem {
  if (type === "mc" || type === "nghe") return { q: "", o: ["", ""], a: 0 };
  if (type === "sel") return { q: "{B}", a: [[""]] };
  if (type === "ord") return { vi: "", w: [""], ok: [""] };
  return { q: "", m: "" };
}

function makeSection(type: HskPracticeSection["t"]): HskPracticeSection {
  return { t: type, h: "Phần mới", items: [makeQuestion(type)] };
}

function updateQuestionAt(
  lesson: HskPracticeLesson,
  sectionIndex: number,
  questionIndex: number,
  update: (question: HskPracticeItem) => HskPracticeItem,
): HskPracticeLesson {
  return {
    ...lesson,
    s: lesson.s.map((section, index) => index !== sectionIndex
      ? section
      : {
          ...section,
          items: section.items.map((question, itemIndex) =>
            itemIndex === questionIndex ? update(question) : question,
          ),
        }),
  };
}

export function HskPracticeEditor({ data }: { data: HskPracticeEditorData }) {
  const fetcher = useFetcher<HskPracticeFetcherData>();
  const [lesson, setLesson] = useState(data.lesson);
  const [pinyin, setPinyin] = useState(data.pinyin);
  const [pinyinSearch, setPinyinSearch] = useState("");
  const [newSectionType, setNewSectionType] = useState<HskPracticeSection["t"]>("mc");
  const editorKey = `${data.courseCode}:${data.lessonIndex}`;
  const previousEditorKey = useRef(editorKey);

  useEffect(() => {
    if (previousEditorKey.current !== editorKey) {
      previousEditorKey.current = editorKey;
      setLesson(data.lesson);
      setPinyin(data.pinyin);
      return;
    }
    if (fetcher.data?.hskPracticeSaved) {
      setLesson(data.lesson);
      setPinyin(data.pinyin);
    }
  }, [data.lesson, data.pinyin, editorKey, fetcher.data?.hskPracticeSaved]);

  const matchingPinyin = useMemo(() =>
    Object.entries(pinyin)
      .filter(([character]) => character.includes(pinyinSearch.trim()))
      .slice(0, 24),
  [pinyin, pinyinSearch]);

  const updateSection = (
    sectionIndex: number,
    update: (section: HskPracticeSection) => HskPracticeSection,
  ) => {
    setLesson((current) => ({
      ...current,
      s: current.s.map((section, index) =>
        index === sectionIndex ? update(section) : section,
      ),
    }));
  };

  const updateQuestion = (
    sectionIndex: number,
    questionIndex: number,
    update: (question: HskPracticeItem) => HskPracticeItem,
  ) => setLesson((current) =>
    updateQuestionAt(current, sectionIndex, questionIndex, update),
  );

  const addSection = () => setLesson((current) => ({
    ...current,
    s: [...current.s, makeSection(newSectionType)],
  }));

  const saving = fetcher.state !== "idle";
  const hasUnsavedChanges = JSON.stringify(lesson) !== JSON.stringify(data.lesson)
    || JSON.stringify(pinyin) !== JSON.stringify(data.pinyin);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle>Nội dung luyện tập HSK {data.level}</CardTitle>
              <CardDescription className="mt-1">
                Chỉnh từng phần và từng câu. Các thay đổi được lưu riêng theo bài, dạng bài và câu hỏi.
              </CardDescription>
            </div>
            <Badge variant="outline">{lesson.s.length} dạng bài · {lesson.s.reduce((total, section) => total + section.items.length, 0)} câu</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <fetcher.Form method="post" className="space-y-6">
            <input type="hidden" name="intent" value="hsk-practice-save" />
            <input type="hidden" name="lessonData" value={JSON.stringify(lesson)} />
            <input type="hidden" name="pinyinData" value={JSON.stringify(pinyin)} />

            {fetcher.data?.hskPracticeError && fetcher.state === "idle" && (
              <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                {fetcher.data.hskPracticeError}
              </div>
            )}
            {fetcher.data?.hskPracticeSaved && !hasUnsavedChanges && fetcher.state === "idle" && (
              <div role="status" className="rounded-md border border-emerald-600/25 bg-emerald-600/5 p-3 text-sm text-emerald-800 dark:text-emerald-300">
                Đã lưu nội dung luyện tập.
              </div>
            )}

            <section aria-labelledby="hsk-practice-lesson-heading" className="space-y-4">
              <h2 id="hsk-practice-lesson-heading" className="text-base font-semibold">Thông tin bài học</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="hsk-practice-title">Tên bài</Label>
                  <Input
                    id="hsk-practice-title"
                    value={lesson.t}
                    onChange={(event) => setLesson((current) => ({ ...current, t: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="hsk-practice-translation">Nghĩa tiếng Việt</Label>
                  <Input
                    id="hsk-practice-translation"
                    value={lesson.vi}
                    onChange={(event) => setLesson((current) => ({ ...current, vi: event.target.value }))}
                  />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <Label htmlFor="hsk-practice-vocabulary">Từ vựng trong bài</Label>
                  <p className="mt-1 text-xs text-muted-foreground">Mỗi dòng theo thứ tự: chữ Hán | pinyin | nghĩa tiếng Việt</p>
                </div>
                <Textarea
                  id="hsk-practice-vocabulary"
                  rows={Math.min(Math.max(lesson.V.length, 4), 12)}
                  value={lesson.V.map((row) => row.join(" | ")).join("\n")}
                  onChange={(event) => {
                    const rows = event.target.value.split("\n").filter((line) => line.trim());
                    setLesson((current) => ({
                      ...current,
                      V: rows.map((line) => {
                        const [chinese = "", reading = "", meaning = ""] = line.split("|").map((part) => part.trim());
                        return [chinese, reading, meaning] as [string, string, string];
                      }),
                    }));
                  }}
                  aria-describedby="hsk-practice-vocabulary-help"
                />
                <p id="hsk-practice-vocabulary-help" className="text-xs text-muted-foreground">
                  Giữ đúng ba cột trên mỗi dòng; xóa dòng để bỏ một từ.
                </p>
              </div>
            </section>

            <section aria-labelledby="hsk-practice-sections-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="hsk-practice-sections-heading" className="text-base font-semibold">Dạng bài và câu hỏi</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Mỗi dạng bài và câu hỏi có thứ tự riêng; xóa câu sẽ cập nhật lại thứ tự khi lưu.</p>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="sr-only" htmlFor="hsk-new-section-type">Loại dạng bài mới</Label>
                  <select
                    id="hsk-new-section-type"
                    className="h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={newSectionType}
                    onChange={(event) => setNewSectionType(event.target.value as HskPracticeSection["t"])}
                  >
                    {Object.entries(sectionTypeLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  <Button type="button" variant="outline" size="sm" onClick={addSection}>
                    <Plus className="mr-1.5 h-4 w-4" />
                    Thêm dạng bài
                  </Button>
                </div>
              </div>

              {lesson.s.length === 0 && (
                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Bài chưa có dạng bài nào. Dùng “Thêm dạng bài” để bắt đầu.
                </div>
              )}

              {lesson.s.map((section, sectionIndex) => (
                <details key={`section-${sectionIndex}`} className="rounded-lg border bg-background" open={sectionIndex === 0}>
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1 truncate font-medium">{section.h || "Chưa đặt tên"}</span>
                    <Badge variant="secondary">{sectionTypeLabels[section.t]}</Badge>
                    <span className="text-xs text-muted-foreground">{section.items.length} câu</span>
                  </summary>
                  <div className="space-y-5 border-t p-4">
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                      <div className="space-y-2">
                        <Label htmlFor={`hsk-section-title-${sectionIndex}`}>Tên dạng bài</Label>
                        <Input
                          id={`hsk-section-title-${sectionIndex}`}
                          value={section.h}
                          onChange={(event) => updateSection(sectionIndex, (current) => ({ ...current, h: event.target.value }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Dạng bài</Label>
                        <div className="flex h-10 items-center">
                          <Badge variant="secondary">{sectionTypeLabels[section.t]}</Badge>
                        </div>
                      </div>
                    </div>

                    {section.t === "sel" && (
                      <div className="space-y-2">
                        <Label htmlFor={`hsk-section-bank-${sectionIndex}`}>Ngân hàng từ (mỗi từ một dòng)</Label>
                        <Textarea
                          id={`hsk-section-bank-${sectionIndex}`}
                          rows={3}
                          value={(section.bank ?? []).join("\n")}
                          onChange={(event) => updateSection(sectionIndex, (current) => ({
                            ...current,
                            bank: event.target.value.split("\n").filter((word) => word.trim()),
                          }))}
                        />
                      </div>
                    )}

                    {section.t === "nghe" && (
                      <div className="space-y-2">
                        <Label htmlFor={`hsk-section-dialogue-${sectionIndex}`}>Đoạn hội thoại (mỗi dòng: người nói | câu tiếng Trung)</Label>
                        <Textarea
                          id={`hsk-section-dialogue-${sectionIndex}`}
                          rows={4}
                          value={(section.d ?? []).map(([speaker, text]) => `${speaker} | ${text}`).join("\n")}
                          onChange={(event) => updateSection(sectionIndex, (current) => ({
                            ...current,
                            d: event.target.value.split("\n").filter((line) => line.trim()).map((line) => {
                              const separator = line.indexOf("|");
                              return separator < 0
                                ? [line.trim(), ""]
                                : [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
                            }),
                          }))}
                        />
                      </div>
                    )}

                    {section.items.map((question, questionIndex) => (
                      <details key={`question-${sectionIndex}-${questionIndex}`} className="rounded-md border" open={questionIndex === 0}>
                        <div className="flex items-center gap-2 px-3 py-2">
                          <summary className="flex min-h-8 flex-1 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                            <span className="font-medium">Câu {questionIndex + 1}</span>
                            <span className="truncate text-xs text-muted-foreground">{question.q || question.vi || "Chưa có nội dung"}</span>
                          </summary>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Xóa câu ${questionIndex + 1}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              updateSection(sectionIndex, (current) => ({
                                ...current,
                                items: current.items.filter((_, index) => index !== questionIndex),
                              }));
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                        <div className="grid gap-4 border-t p-3 sm:grid-cols-2">
                          {section.t === "ord" ? (
                            <div className="space-y-2">
                              <Label htmlFor={`hsk-question-vi-${sectionIndex}-${questionIndex}`}>Yêu cầu tiếng Việt</Label>
                              <Textarea
                                id={`hsk-question-vi-${sectionIndex}-${questionIndex}`}
                                value={question.vi ?? ""}
                                onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, vi: event.target.value }))}
                              />
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <Label htmlFor={`hsk-question-q-${sectionIndex}-${questionIndex}`}>Nội dung câu hỏi</Label>
                              <Textarea
                                id={`hsk-question-q-${sectionIndex}-${questionIndex}`}
                                value={question.q ?? ""}
                                onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, q: event.target.value }))}
                              />
                            </div>
                          )}
                          {section.t !== "ord" && <div className="space-y-2">
                            <Label htmlFor={`hsk-question-meaning-${sectionIndex}-${questionIndex}`}>Gợi ý / nghĩa tiếng Việt</Label>
                            <Textarea
                              id={`hsk-question-meaning-${sectionIndex}-${questionIndex}`}
                              value={question.vi ?? ""}
                              onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, vi: event.target.value }))}
                            />
                          </div>}

                          {(section.t === "mc" || section.t === "nghe") && (
                            <>
                              <div className="space-y-2">
                                <Label htmlFor={`hsk-question-options-${sectionIndex}-${questionIndex}`}>Các lựa chọn (mỗi lựa chọn một dòng)</Label>
                                <Textarea
                                  id={`hsk-question-options-${sectionIndex}-${questionIndex}`}
                                  rows={4}
                                  value={(question.o ?? []).join("\n")}
                                  onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, o: event.target.value.split("\n") }))}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label htmlFor={`hsk-question-answer-${sectionIndex}-${questionIndex}`}>Đáp án đúng</Label>
                                <select
                                  id={`hsk-question-answer-${sectionIndex}-${questionIndex}`}
                                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  value={typeof question.a === "number" ? question.a : 0}
                                  onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, a: Number(event.target.value) }))}
                                >
                                  {(question.o ?? []).map((option, optionIndex) => (
                                    <option key={optionIndex} value={optionIndex}>{option || `Lựa chọn ${optionIndex + 1}`}</option>
                                  ))}
                                </select>
                              </div>
                            </>
                          )}

                          {section.t === "sel" && (
                            <div className="space-y-2 sm:col-span-2">
                              <Label htmlFor={`hsk-question-answer-${sectionIndex}-${questionIndex}`}>Đáp án được chấp nhận</Label>
                              <Textarea
                                id={`hsk-question-answer-${sectionIndex}-${questionIndex}`}
                                rows={3}
                                value={Array.isArray(question.a)
                                  ? question.a.map((slot) => Array.isArray(slot) ? slot.join(" | ") : "").join("\n")
                                  : ""}
                                onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({
                                  ...current,
                                  a: event.target.value.split("\n").map((slot) => slot.split("|").map((answer) => answer.trim()).filter(Boolean)),
                                }))}
                                aria-describedby={`hsk-question-answer-help-${sectionIndex}-${questionIndex}`}
                              />
                              <p id={`hsk-question-answer-help-${sectionIndex}-${questionIndex}`} className="text-xs text-muted-foreground">
                                Mỗi dòng là một ô trống; dùng | để phân cách các đáp án tương đương.
                              </p>
                            </div>
                          )}

                          {section.t === "ord" && (
                            <>
                              <div className="space-y-2">
                                <Label htmlFor={`hsk-question-words-${sectionIndex}-${questionIndex}`}>Từ / cụm từ (mỗi dòng một lựa chọn)</Label>
                                <Textarea
                                  id={`hsk-question-words-${sectionIndex}-${questionIndex}`}
                                  rows={4}
                                  value={(question.w ?? []).join("\n")}
                                  onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, w: event.target.value.split("\n") }))}
                                />
                              </div>
                              <div className="space-y-2">
                                <Label htmlFor={`hsk-question-answers-${sectionIndex}-${questionIndex}`}>Câu đúng (mỗi câu một dòng)</Label>
                                <Textarea
                                  id={`hsk-question-answers-${sectionIndex}-${questionIndex}`}
                                  rows={4}
                                  value={Array.isArray(question.ok) ? question.ok.filter((answer): answer is string => typeof answer === "string").join("\n") : ""}
                                  onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, ok: event.target.value.split("\n") }))}
                                />
                              </div>
                            </>
                          )}

                          {section.t === "qa" && (
                            <div className="space-y-2 sm:col-span-2">
                              <Label htmlFor={`hsk-question-model-${sectionIndex}-${questionIndex}`}>Đáp án mẫu cho giáo viên tham khảo</Label>
                              <Textarea
                                id={`hsk-question-model-${sectionIndex}-${questionIndex}`}
                                value={question.m ?? ""}
                                onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, m: event.target.value }))}
                              />
                            </div>
                          )}

                          <div className="space-y-2">
                            <Label htmlFor={`hsk-question-image-${sectionIndex}-${questionIndex}`}>URL hình ảnh (nếu có)</Label>
                            <Input
                              id={`hsk-question-image-${sectionIndex}-${questionIndex}`}
                              value={question.img ?? ""}
                              onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, img: event.target.value }))}
                            />
                          </div>
                          {(section.t === "mc" || section.t === "nghe") && (
                            <div className="space-y-2">
                              <Label htmlFor={`hsk-question-cue-${sectionIndex}-${questionIndex}`}>Gợi ý hình / ký hiệu (nếu có)</Label>
                              <Input
                                id={`hsk-question-cue-${sectionIndex}-${questionIndex}`}
                                value={question.cue ?? ""}
                                onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, cue: event.target.value }))}
                              />
                            </div>
                          )}
                          <div className="space-y-2">
                            <Label htmlFor={`hsk-question-alt-${sectionIndex}-${questionIndex}`}>Mô tả hình ảnh</Label>
                            <Input
                              id={`hsk-question-alt-${sectionIndex}-${questionIndex}`}
                              value={typeof question.alt === "string" ? question.alt : ""}
                              onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, alt: event.target.value }))}
                            />
                          </div>
                          <div className="space-y-2 sm:col-span-2">
                            <Label htmlFor={`hsk-question-explanation-${sectionIndex}-${questionIndex}`}>Giải thích</Label>
                            <Textarea
                              id={`hsk-question-explanation-${sectionIndex}-${questionIndex}`}
                              value={question.e ?? ""}
                              onChange={(event) => updateQuestion(sectionIndex, questionIndex, (current) => ({ ...current, e: event.target.value }))}
                            />
                          </div>
                        </div>
                      </details>
                    ))}

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => updateSection(sectionIndex, (current) => ({
                          ...current,
                          items: [...current.items, makeQuestion(current.t)],
                        }))}
                      >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Thêm câu
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setLesson((current) => ({
                          ...current,
                          s: current.s.filter((_, index) => index !== sectionIndex),
                        }))}
                      >
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        Xóa dạng bài
                      </Button>
                    </div>
                  </div>
                </details>
              ))}
            </section>

            <details className="rounded-md border p-4">
              <summary className="cursor-pointer font-medium">Từ điển pinyin của khóa</summary>
              <div className="mt-4 space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="hsk-pinyin-search">Lọc theo chữ Hán</Label>
                  <Input
                    id="hsk-pinyin-search"
                    value={pinyinSearch}
                    onChange={(event) => setPinyinSearch(event.target.value)}
                    placeholder="Nhập chữ cần tìm"
                  />
                </div>
                <p className="text-xs text-muted-foreground">Đang hiển thị tối đa 24 mục khớp. Chỉ đổi mục từ điển cần thiết cho các bài trong khóa.</p>
                {matchingPinyin.map(([character, reading]) => (
                  <div key={character} className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-3">
                    <span className="text-center text-lg" lang="zh">{character}</span>
                    <Input
                      aria-label={`Pinyin cho ${character}`}
                      value={reading}
                      onChange={(event) => setPinyin((current) => ({ ...current, [character]: event.target.value }))}
                    />
                  </div>
                ))}
              </div>
            </details>

            <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">Bài {data.lessonIndex + 1} · {data.courseCode}</p>
              <Button type="submit" disabled={saving}>
                <Save className="mr-1.5 h-4 w-4" />
                {saving ? "Đang lưu…" : "Lưu nội dung"}
              </Button>
            </div>
          </fetcher.Form>
        </CardContent>
      </Card>
    </div>
  );
}
