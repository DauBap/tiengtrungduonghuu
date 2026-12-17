import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import { Plus, Trash2, X, Loader2 } from "lucide-react";
import { Overlay } from "~/components/common/overlay";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import {
  COURSE_ASSESSMENT_QUESTION_META,
  COURSE_ASSESSMENT_QUESTION_TYPES,
  readCourseAssessmentPayload,
} from "~/lib/course-assessment";
import type { CourseAssessmentQuestionType } from "@prisma/client";

type QuestionRecord = {
  id: string;
  type: CourseAssessmentQuestionType;
  prompt: string;
  explanation: string | null;
  points: number;
  payload: unknown;
};

type SectionOption = { id: string; title: string };
type OptionInput = { content: string; isCorrect: boolean };
type FetcherResult = { error?: string; field?: string; success?: boolean };

export function CourseAssessmentQuestionForm({
  question,
  sections,
  defaultSectionId,
  onClose,
}: {
  question: QuestionRecord | null;
  sections: SectionOption[];
  defaultSectionId?: string;
  onClose: () => void;
}) {
  const fetcher = useFetcher<FetcherResult>();
  const existingPayload = readCourseAssessmentPayload(question?.payload);
  const [type, setType] = useState<CourseAssessmentQuestionType>(question?.type ?? "SINGLE_CHOICE");
  const [options, setOptions] = useState<OptionInput[]>(
    existingPayload.options.length > 0
      ? existingPayload.options.map(({ content, isCorrect }) => ({ content, isCorrect }))
      : [{ content: "", isCorrect: true }, { content: "", isCorrect: false }],
  );
  const isLoading = fetcher.state !== "idle";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.success) onClose();
  }, [fetcher.state, fetcher.data, onClose]);

  const usesOptions = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "LISTENING"].includes(type);
  const usesAnswerKey = !usesOptions && type !== "ORDERING";

  return (
    <Overlay onClose={onClose} closeOnEscape className="max-w-3xl">
      <fetcher.Form method="post" className="max-h-[85vh] space-y-4 overflow-y-auto p-1">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">{question ? "Sửa câu hỏi" : "Thêm câu hỏi vào đề"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Câu hỏi và đáp án chỉ lưu trong đề kiểm tra này, không đưa vào Kho câu hỏi.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Đóng">
            <X className="h-5 w-5" />
          </button>
        </div>

        {fetcher.data?.error && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}

        <input type="hidden" name="intent" value={question ? "question-update" : "question-create"} />
        {question && <input type="hidden" name="questionId" value={question.id} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="assessment-question-type">Dạng câu hỏi</Label>
            <select
              id="assessment-question-type"
              name="type"
              value={type}
              onChange={(event) => setType(event.target.value as CourseAssessmentQuestionType)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {COURSE_ASSESSMENT_QUESTION_TYPES.map((value) => (
                <option key={value} value={value}>{COURSE_ASSESSMENT_QUESTION_META[value].label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="assessment-question-section">Phần đề</Label>
            <select
              id="assessment-question-section"
              name="sectionId"
              defaultValue={defaultSectionId ?? sections[0]?.id ?? ""}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              required
            >
              {sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="assessment-question-prompt">Nội dung câu hỏi</Label>
          <Textarea
            id="assessment-question-prompt"
            name="prompt"
            rows={3}
            maxLength={5000}
            defaultValue={question?.prompt ?? ""}
            required
          />
        </div>

        {type === "PINYIN_FILL" && (
          <div className="space-y-2">
            <Label htmlFor="assessment-question-pinyin">Pinyin gợi ý</Label>
            <Input
              id="assessment-question-pinyin"
              name="pinyinHint"
              defaultValue={existingPayload.pinyinHint}
              placeholder="Ví dụ: nǐ hǎo"
              required
            />
          </div>
        )}

        {usesOptions && (
          <fieldset className="space-y-3 rounded-md border p-3">
            <legend className="px-1 text-sm font-medium">Lựa chọn và đáp án đúng</legend>
            {type === "TRUE_FALSE" && (
              <p className="text-xs text-muted-foreground">Nhập hai lựa chọn, ví dụ “Đúng” và “Sai”.</p>
            )}
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  type={type === "MULTIPLE_CHOICE" ? "checkbox" : "radio"}
                  name={`optionCorrect-${index}`}
                  aria-label={`Đánh dấu lựa chọn ${index + 1} là đáp án đúng`}
                  checked={option.isCorrect}
                  onChange={() => setOptions((current) => current.map((item, itemIndex) => ({
                    ...item,
                    isCorrect: type === "MULTIPLE_CHOICE" ? itemIndex === index ? !item.isCorrect : item.isCorrect : itemIndex === index,
                  })))}
                  className="h-4 w-4 shrink-0 accent-primary"
                />
                <Input
                  name="optionContent"
                  value={option.content}
                  onChange={(event) => setOptions((current) => current.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, content: event.target.value } : item))}
                  placeholder={`Lựa chọn ${index + 1}`}
                  aria-label={`Nội dung lựa chọn ${index + 1}`}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="Xóa lựa chọn"
                  disabled={options.length <= 2}
                  onClick={() => setOptions((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => setOptions((current) => [
              ...current,
              { content: "", isCorrect: false },
            ])}>
              <Plus className="mr-1.5 h-4 w-4" />Thêm lựa chọn
            </Button>
          </fieldset>
        )}

        {type === "ORDERING" && (
          <div className="space-y-2">
            <Label htmlFor="assessment-question-ordering">Các từ / cụm từ theo đúng thứ tự</Label>
            <Textarea
              id="assessment-question-ordering"
              name="orderedTokens"
              rows={4}
              defaultValue={existingPayload.orderedTokens.join("\n")}
              placeholder={"我\n明天\n去北京"}
              required
            />
            <p className="text-xs text-muted-foreground">Mỗi dòng là một phần; thứ tự này là đáp án chuẩn.</p>
          </div>
        )}

        {type === "LISTENING" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="assessment-question-audio">URL âm thanh (không bắt buộc)</Label>
              <Input id="assessment-question-audio" name="audioUrl" defaultValue={existingPayload.audioUrl} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="assessment-question-transcript">Bản nghe (không bắt buộc)</Label>
              <Input id="assessment-question-transcript" name="transcript" defaultValue={existingPayload.transcript} />
            </div>
          </div>
        )}

        {usesAnswerKey && (
          <div className="space-y-3 rounded-md border p-3">
            <p className="text-sm font-medium">Đáp án chấp nhận</p>
            <p className="text-xs text-muted-foreground">
              Có đáp án chuẩn thì hệ thống tự chấm; để trống nếu cần giáo viên đánh giá.
            </p>
            <div className="space-y-2">
              <Label htmlFor="assessment-question-answer">Đáp án chuẩn (không bắt buộc)</Label>
              <Textarea
                id="assessment-question-answer"
                name="answerKey"
                rows={2}
                defaultValue={existingPayload.answerKey}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="assessment-question-accepted">Đáp án tương đương (mỗi dòng một đáp án)</Label>
              <Textarea
                id="assessment-question-accepted"
                name="acceptedAnswers"
                rows={3}
                defaultValue={existingPayload.acceptedAnswers.join("\n")}
              />
            </div>
          </div>
        )}

        {type === "ESSAY" && (
          <div className="space-y-2">
            <Label htmlFor="assessment-question-rubric">Gợi ý chấm (không bắt buộc)</Label>
            <Textarea id="assessment-question-rubric" name="rubric" rows={3} defaultValue={existingPayload.rubric} />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="assessment-question-points">Điểm</Label>
            <Input
              id="assessment-question-points"
              name="points"
              type="number"
              min="0.1"
              max="100"
              step="0.1"
              defaultValue={question?.points ?? 1}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="assessment-question-explanation">Giải thích (không bắt buộc)</Label>
            <Input
              id="assessment-question-explanation"
              name="explanation"
              maxLength={2000}
              defaultValue={question?.explanation ?? ""}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Hủy</Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {isLoading ? "Đang lưu..." : question ? "Lưu câu hỏi" : "Thêm câu hỏi"}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}
