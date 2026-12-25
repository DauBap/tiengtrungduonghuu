import type { CourseAssessmentQuestionType } from "@prisma/client";

export const COURSE_ASSESSMENT_QUESTION_TYPES = [
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "TRUE_FALSE",
  "LISTENING",
  "ORDERING",
  "TRANSLATION_ZH_VI",
  "TRANSLATION_VI_ZH",
  "PINYIN_FILL",
  "ESSAY",
] as const satisfies readonly CourseAssessmentQuestionType[];

export const COURSE_ASSESSMENT_QUESTION_META: Record<
  CourseAssessmentQuestionType,
  { label: string }
> = {
  SINGLE_CHOICE: { label: "Trắc nghiệm một đáp án" },
  MULTIPLE_CHOICE: { label: "Trắc nghiệm nhiều đáp án" },
  TRUE_FALSE: { label: "Đúng / Sai" },
  LISTENING: { label: "Nghe hiểu" },
  ORDERING: { label: "Sắp xếp câu" },
  TRANSLATION_ZH_VI: { label: "Dịch Trung → Việt" },
  TRANSLATION_VI_ZH: { label: "Dịch Việt → Trung" },
  PINYIN_FILL: { label: "Điền chữ Hán theo pinyin" },
  ESSAY: { label: "Viết đoạn" },
};

export type CourseAssessmentOption = {
  content: string;
  isCorrect: boolean;
  order: number;
};

export type CourseAssessmentQuestionPayload = {
  options: CourseAssessmentOption[];
  orderedTokens: string[];
  displayTokens: string[];
  answerKey: string;
  acceptedAnswers: string[];
  pinyinHint: string;
  audioUrl: string;
  transcript: string;
  rubric: string;
};

export type ParsedCourseAssessmentQuestion = {
  type: CourseAssessmentQuestionType;
  prompt: string;
  explanation: string | null;
  points: number;
  payload: CourseAssessmentQuestionPayload;
};

export type FormParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; field?: string };

export type CourseAssessmentRunSettings = {
  durationMinutes: number;
  maxAttempts: number;
  passScore: number;
  showScore: boolean;
  showCorrectAnswers: boolean;
  showExplanations: boolean;
  autoSubmitOnExpire: boolean;
};

export type CourseAssessmentAnswerValue = string | string[];

export type CourseAssessmentSnapshotQuestion = {
  id: string;
  type: CourseAssessmentQuestionType;
  prompt: string;
  explanation: string | null;
  points: number;
  required: boolean;
  payload: CourseAssessmentQuestionPayload;
};

export type CourseAssessmentSnapshotSection = {
  id: string;
  title: string;
  description: string | null;
  stimulus: string | null;
  questions: CourseAssessmentSnapshotQuestion[];
};

export function formatCourseAssessmentQuestionPrompt(prompt: string, questionNumber: number) {
  const content = prompt.replace(/^Câu\s*\d+\s*[.):：、-]?\s*/i, "");
  return `Câu ${questionNumber}. ${content}`;
}

function isPinyinOnlyText(text: string) {
  const content = text.trim().replace(/^(?:[A-D][.)、]\s*|Câu\s*\d+\s*[.):：、-]?\s*)/i, "");
  return content.length > 0
    && /^[A-Za-züÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ0-9\s'’.,!?;:()\-]+$/.test(content)
    && /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ]/i.test(content)
    && !/[ăâđêôơư]/i.test(content);
}

function isPinyinAnnotation(text: string) {
  const content = text.trim();
  return content.length > 0
    && /^[A-Za-züÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ0-9\s'’.,!?;:\-]+$/.test(content)
    && /[A-Za-z]/.test(content)
    && !/[ăâđêôơư]/i.test(content);
}

export function hideCourseAssessmentPinyin(
  text: string,
  options: { hideRomanizedLines?: boolean; hideStandalonePinyin?: boolean } = {},
) {
  let hidden = text.replace(
    /(^|\n)[ \t]*Pinyin:[ \t]*\r?\n[\s\S]*?(?=\r?\n[ \t]*\r?\n|$)/gi,
    "$1",
  );

  if (options.hideRomanizedLines) {
    hidden = hidden
      .split(/\r?\n/)
      .filter((line) => !isPinyinOnlyText(line))
      .join("\n");
  }

  hidden = hidden
    .replace(/(^|\n)[ \t]*\(([^()\r\n]+)\)[ \t]*(?=\r?\n|$)/g, (match, lineStart: string, content: string) =>
      isPinyinOnlyText(content) ? lineStart : match)
    .replace(/([\u3400-\u9fff”"'’])\s*[（(]([^()（）]+)[）)]/g, (match, preceding: string, content: string) =>
      isPinyinAnnotation(content) ? preceding : match);

  if (options.hideStandalonePinyin && isPinyinOnlyText(hidden)) return "";

  return hidden.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function isCourseAssessmentQuestionType(value: string): value is CourseAssessmentQuestionType {
  return (COURSE_ASSESSMENT_QUESTION_TYPES as readonly string[]).includes(value);
}

function settingsObject(value: unknown, name: string): Record<string, unknown> {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Cấu hình ${name} của đề kiểm tra không hợp lệ.`);
  }
  return value as Record<string, unknown>;
}

function readSettingInteger(
  section: Record<string, unknown>,
  key: string,
  fallback: number,
  maximum = Number.MAX_SAFE_INTEGER,
) {
  const value = section[key];
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > maximum) {
    throw new Error(`Cấu hình ${key} của đề kiểm tra không hợp lệ.`);
  }
  return value;
}

function readSettingBoolean(section: Record<string, unknown>, key: string, fallback: boolean) {
  const value = section[key];
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") throw new Error(`Cấu hình ${key} của đề kiểm tra không hợp lệ.`);
  return value;
}

export function readCourseAssessmentRunSettings(value: unknown): CourseAssessmentRunSettings {
  const root = settingsObject(value, "tổng");
  const timing = settingsObject(root.timing, "thời gian");
  const attempts = settingsObject(root.attempts, "số lượt");
  const general = settingsObject(root.general, "chung");
  const result = settingsObject(root.result, "kết quả");
  return {
    durationMinutes: readSettingInteger(timing, "durationMinutes", 0),
    maxAttempts: readSettingInteger(attempts, "maxAttempts", 5),
    passScore: readSettingInteger(general, "passScore", 50, 100),
    showScore: readSettingBoolean(result, "showScore", true),
    showCorrectAnswers: readSettingBoolean(result, "showCorrectAnswers", true),
    showExplanations: readSettingBoolean(result, "showExplanation", true),
    autoSubmitOnExpire: readSettingBoolean(timing, "autoSubmitOnExpire", true),
  };
}

function shuffleTokens(tokens: string[]) {
  const shuffled = [...tokens];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  if (shuffled.length > 1 && shuffled.every((token, index) => token === tokens[index])) {
    shuffled.push(shuffled.shift()!);
  }
  return shuffled;
}

export function createCourseAssessmentSnapshot(
  sections: Array<{
    id: string;
    title: string;
    description: string | null;
    stimulus: string | null;
    questions: Array<{
      id: string;
      type: CourseAssessmentQuestionType;
      prompt: string;
      explanation: string | null;
      points: number;
      required: boolean;
      payload: unknown;
    }>;
  }>,
): CourseAssessmentSnapshotSection[] {
  return sections.map((section) => ({
    id: section.id,
    title: section.title,
    description: section.description,
    stimulus: section.stimulus,
    questions: section.questions.map((question) => {
      const payload = readCourseAssessmentPayload(question.payload);
      return {
        ...question,
        payload: { ...payload, displayTokens: shuffleTokens(payload.orderedTokens) },
      };
    }),
  }));
}

export function readCourseAssessmentSnapshot(value: unknown): CourseAssessmentSnapshotSection[] {
  if (!Array.isArray(value)) throw new Error("Dữ liệu đề trong lượt làm không hợp lệ.");
  return value.map((sectionValue) => {
    if (!sectionValue || typeof sectionValue !== "object" || Array.isArray(sectionValue)) {
      throw new Error("Dữ liệu phần đề trong lượt làm không hợp lệ.");
    }
    const section = sectionValue as Record<string, unknown>;
    if (typeof section.id !== "string" || typeof section.title !== "string" || !Array.isArray(section.questions)) {
      throw new Error("Dữ liệu phần đề trong lượt làm không đầy đủ.");
    }
    return {
      id: section.id,
      title: section.title,
      description: typeof section.description === "string" ? section.description : null,
      stimulus: typeof section.stimulus === "string" ? section.stimulus : null,
      questions: section.questions.map((questionValue) => {
        if (!questionValue || typeof questionValue !== "object" || Array.isArray(questionValue)) {
          throw new Error("Dữ liệu câu hỏi trong lượt làm không hợp lệ.");
        }
        const question = questionValue as Record<string, unknown>;
        const type = typeof question.type === "string" && isCourseAssessmentQuestionType(question.type)
          ? question.type
          : null;
        if (
          !type
          || typeof question.id !== "string"
          || typeof question.prompt !== "string"
          || typeof question.points !== "number"
          || !Number.isFinite(question.points)
          || question.points <= 0
          || typeof question.required !== "boolean"
        ) {
          throw new Error("Dữ liệu câu hỏi trong lượt làm không đầy đủ.");
        }
        return {
          id: question.id,
          type,
          prompt: question.prompt,
          explanation: typeof question.explanation === "string" ? question.explanation : null,
          points: question.points,
          required: question.required,
          payload: readCourseAssessmentPayload(question.payload),
        };
      }),
    };
  });
}

export function parseCourseAssessmentAnswerResponse(
  type: CourseAssessmentQuestionType,
  payloadValue: unknown,
  value: unknown,
): FormParseResult<CourseAssessmentAnswerValue> {
  const payload = readCourseAssessmentPayload(payloadValue);
  const validOptions = new Set(payload.options.map((option) => option.content));

  if (type === "MULTIPLE_CHOICE") {
    if (!Array.isArray(value) || value.some((answer) => typeof answer !== "string")) {
      return { ok: false, error: "Câu trả lời trắc nghiệm không hợp lệ." };
    }
    const answers = value as string[];
    if (answers.some((answer) => !validOptions.has(answer)) || new Set(answers).size !== answers.length) {
      return { ok: false, error: "Có lựa chọn không thuộc câu hỏi." };
    }
    return { ok: true, data: answers };
  }

  if (type === "SINGLE_CHOICE" || type === "TRUE_FALSE" || type === "LISTENING") {
    if (typeof value !== "string") return { ok: false, error: "Câu trả lời trắc nghiệm không hợp lệ." };
    if (value && !validOptions.has(value)) return { ok: false, error: "Lựa chọn không thuộc câu hỏi." };
    return { ok: true, data: value };
  }

  if (type === "ORDERING") {
    if (!Array.isArray(value) || value.some((answer) => typeof answer !== "string")) {
      return { ok: false, error: "Câu trả lời sắp xếp không hợp lệ." };
    }
    const answers = value as string[];
    if (answers.length > payload.orderedTokens.length || answers.some((answer) => answer && !payload.orderedTokens.includes(answer))) {
      return { ok: false, error: "Có từ hoặc cụm từ không thuộc câu hỏi." };
    }
    return { ok: true, data: answers };
  }

  if (typeof value !== "string") return { ok: false, error: "Câu trả lời phải là nội dung văn bản." };
  if (value.length > 20000) return { ok: false, error: "Câu trả lời vượt quá độ dài cho phép." };
  return { ok: true, data: value };
}

export function readCourseAssessmentPayload(value: unknown): CourseAssessmentQuestionPayload {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const options = Array.isArray(raw.options)
    ? raw.options.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const option = item as Record<string, unknown>;
        if (typeof option.content !== "string") return [];
        return [{
          content: option.content,
          isCorrect: option.isCorrect === true,
          order: typeof option.order === "number" ? option.order : 0,
        }];
      })
    : [];
  const strings = (input: unknown) =>
    Array.isArray(input) ? input.filter((item): item is string => typeof item === "string") : [];

  return {
    options,
    orderedTokens: strings(raw.orderedTokens),
    displayTokens: strings(raw.displayTokens),
    answerKey: typeof raw.answerKey === "string" ? raw.answerKey : "",
    acceptedAnswers: strings(raw.acceptedAnswers),
    pinyinHint: typeof raw.pinyinHint === "string" ? raw.pinyinHint : "",
    audioUrl: typeof raw.audioUrl === "string" ? raw.audioUrl : "",
    transcript: typeof raw.transcript === "string" ? raw.transcript : "",
    rubric: typeof raw.rubric === "string" ? raw.rubric : "",
  };
}

export function parseCourseAssessmentQuestionForm(
  form: FormData,
): FormParseResult<ParsedCourseAssessmentQuestion> {
  const typeValue = String(form.get("type") ?? "");
  if (!isCourseAssessmentQuestionType(typeValue)) {
    return { ok: false, error: "Dạng câu hỏi không hợp lệ.", field: "type" };
  }

  const prompt = String(form.get("prompt") ?? "").trim();
  if (!prompt) return { ok: false, error: "Vui lòng nhập nội dung câu hỏi.", field: "prompt" };
  if (prompt.length > 5000) return { ok: false, error: "Nội dung câu hỏi quá dài.", field: "prompt" };

  const points = Number(form.get("points"));
  if (!Number.isFinite(points) || points <= 0 || points > 100) {
    return { ok: false, error: "Điểm câu hỏi phải lớn hơn 0 và không quá 100.", field: "points" };
  }

  const optionContents = form.getAll("optionContent").map((value) => String(value).trim());
  if (optionContents.some((content) => !content)) {
    return { ok: false, error: "Không được để trống lựa chọn.", field: "options" };
  }
  const options = optionContents.map((content, index) => ({
    content,
    isCorrect: form.get(`optionCorrect-${index}`) === "on",
    order: index,
  }));
  const answerKey = String(form.get("answerKey") ?? "").trim();
  const acceptedAnswers = String(form.get("acceptedAnswers") ?? "")
    .split(/\r?\n/)
    .map((answer) => answer.trim())
    .filter(Boolean);
  const orderedTokens = String(form.get("orderedTokens") ?? "")
    .split(/\r?\n/)
    .map((token) => token.trim())
    .filter(Boolean);
  const pinyinHint = String(form.get("pinyinHint") ?? "").trim();
  const audioUrl = String(form.get("audioUrl") ?? "").trim();

  if (["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "LISTENING"].includes(typeValue)) {
    if (options.length < 2) return { ok: false, error: "Cần ít nhất hai lựa chọn.", field: "options" };
    if (typeValue === "TRUE_FALSE" && options.length !== 2) {
      return { ok: false, error: "Dạng Đúng / Sai phải có đúng hai lựa chọn.", field: "options" };
    }
    if (new Set(options.map((option) => option.content)).size !== options.length) {
      return { ok: false, error: "Có hai lựa chọn trùng nội dung.", field: "options" };
    }
    if (!options.some((option) => option.isCorrect)) {
      return { ok: false, error: "Hãy đánh dấu đáp án đúng.", field: "options" };
    }
    if (typeValue === "MULTIPLE_CHOICE") {
      const correctCount = options.filter((option) => option.isCorrect).length;
      if (correctCount < 2 || correctCount === options.length) {
        return { ok: false, error: "Cần ít nhất hai đáp án đúng và một lựa chọn sai.", field: "options" };
      }
    }
    if (typeValue !== "MULTIPLE_CHOICE" && options.filter((option) => option.isCorrect).length !== 1) {
      return { ok: false, error: "Dạng này chỉ được có một đáp án đúng.", field: "options" };
    }
  }

  if (typeValue === "LISTENING" && !audioUrl) {
    return { ok: false, error: "Câu nghe cần có đường dẫn âm thanh.", field: "audioUrl" };
  }
  if (typeValue === "ORDERING" && orderedTokens.length < 2) {
    return { ok: false, error: "Nhập ít nhất hai dòng theo đúng thứ tự.", field: "orderedTokens" };
  }
  if (typeValue === "PINYIN_FILL" && !pinyinHint) {
    return { ok: false, error: "Vui lòng nhập pinyin gợi ý.", field: "pinyinHint" };
  }

  const explanation = String(form.get("explanation") ?? "").trim();
  return {
    ok: true,
    data: {
      type: typeValue,
      prompt,
      explanation: explanation || null,
      points,
      payload: {
        options,
        orderedTokens,
        displayTokens: [],
        answerKey,
        acceptedAnswers,
        pinyinHint,
        audioUrl,
        transcript: String(form.get("transcript") ?? "").trim(),
        rubric: String(form.get("rubric") ?? "").trim(),
      },
    },
  };
}

function normalizeAnswer(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export function courseAssessmentQuestionNeedsTeacherGrading(
  type: CourseAssessmentQuestionType,
  payloadValue: unknown,
) {
  const payload = readCourseAssessmentPayload(payloadValue);
  if (["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "LISTENING"].includes(type)) {
    return !payload.options.some((option) => option.isCorrect);
  }
  if (type === "ORDERING") return payload.orderedTokens.length < 2;
  if (type === "TRANSLATION_ZH_VI" || type === "TRANSLATION_VI_ZH" || type === "ESSAY") return true;
  return !payload.answerKey.trim() && !payload.acceptedAnswers.some((answer) => answer.trim());
}

export function gradeCourseAssessmentAnswer(
  type: CourseAssessmentQuestionType,
  payloadValue: unknown,
  response: string | string[],
  points: number,
) {
  const payload = readCourseAssessmentPayload(payloadValue);
  if (courseAssessmentQuestionNeedsTeacherGrading(type, payload)) {
    return { score: null, isGraded: false };
  }

  if (type === "ORDERING") {
    const submitted = Array.isArray(response) ? response : response.split(/\r?\n/);
    const correct = payload.orderedTokens.map(normalizeAnswer);
    const actual = submitted.map(normalizeAnswer);
    const matchesOrder = actual.length === correct.length && actual.every((token, index) => token === correct[index]);
    const matchesAcceptedAnswer = payload.acceptedAnswers.some(
      (answer) => normalizeAnswer(submitted.join("")) === normalizeAnswer(answer),
    );
    const isCorrect = matchesOrder || matchesAcceptedAnswer;
    return { score: isCorrect ? points : 0, isGraded: true };
  }

  if (["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "LISTENING"].includes(type)) {
    const actual = (Array.isArray(response) ? response : [response]).map(normalizeAnswer).sort();
    const correct = payload.options.filter((option) => option.isCorrect).map((option) => normalizeAnswer(option.content)).sort();
    const isCorrect = actual.length === correct.length && actual.every((answer, index) => answer === correct[index]);
    return { score: isCorrect ? points : 0, isGraded: true };
  }

  const acceptedAnswers = [payload.answerKey, ...payload.acceptedAnswers]
    .filter(Boolean)
    .map(normalizeAnswer);
  const actual = normalizeAnswer(Array.isArray(response) ? response.join(" ") : response);
  return { score: acceptedAnswers.includes(actual) ? points : 0, isGraded: true };
}

export function calculateCourseAssessmentResult(
  questions: readonly CourseAssessmentSnapshotQuestion[],
  answers: Readonly<Record<string, CourseAssessmentAnswerValue>>,
  manualScores: Readonly<Record<string, number>>,
  passScore: number,
) {
  let totalPoints = 0;
  let earnedPoints = 0;
  let pendingManualCount = 0;

  for (const question of questions) {
    totalPoints += question.points;
    const response = answers[question.id] ?? "";
    const answered = Array.isArray(response) ? response.length > 0 : response.trim().length > 0;
    const grade = gradeCourseAssessmentAnswer(question.type, question.payload, response, question.points);
    if (grade.isGraded && grade.score !== null) {
      earnedPoints += grade.score;
      continue;
    }
    if (!answered) continue;

    const manualScore = manualScores[question.id];
    if (
      typeof manualScore === "number"
      && Number.isFinite(manualScore)
      && manualScore >= 0
      && manualScore <= question.points
    ) {
      earnedPoints += manualScore;
    } else {
      pendingManualCount += 1;
    }
  }

  const roundPoints = (value: number) => Math.round(value * 100) / 100;
  totalPoints = roundPoints(totalPoints);
  earnedPoints = roundPoints(earnedPoints);
  const percentage = pendingManualCount === 0 && totalPoints > 0
    ? roundPoints((earnedPoints / totalPoints) * 100)
    : null;

  return {
    totalPoints,
    earnedPoints,
    pendingManualCount,
    percentage,
    passed: percentage === null ? null : percentage >= passScore,
  };
}
