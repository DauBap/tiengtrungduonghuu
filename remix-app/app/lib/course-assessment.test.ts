import assert from "node:assert/strict";
import test from "node:test";
import {
  createCourseAssessmentSnapshot,
  calculateCourseAssessmentResult,
  formatCourseAssessmentQuestionPrompt,
  hideCourseAssessmentPinyin,
  gradeCourseAssessmentAnswer,
  parseCourseAssessmentAnswerResponse,
  readCourseAssessmentRunSettings,
} from "./course-assessment";

test("hides Pinyin annotations while preserving Chinese text and Vietnamese parentheticals", () => {
  assert.equal(
    hideCourseAssessmentPinyin("“护照” (hùzhào) là hộ chiếu (nhà, khu dân cư)."),
    "“护照” là hộ chiếu (nhà, khu dân cư).",
  );
  assert.equal(
    hideCourseAssessmentPinyin("我叫李文。\n\nPinyin:\nWǒ jiào Lǐ Wén!"),
    "我叫李文。",
  );
  assert.equal(
    hideCourseAssessmentPinyin("Câu 29. 他看起来很年轻。\n(Tā kàn qilai hěn niánqīng.)"),
    "Câu 29. 他看起来很年轻。",
  );
});

test("hides Pinyin-only lines and choices only when requested", () => {
  assert.equal(
    hideCourseAssessmentPinyin("Câu 45. Wǒ de xíng (li) zài nǎr?\n我的行（..........）在哪儿？", {
      hideRomanizedLines: true,
    }),
    "我的行（..........）在哪儿？",
  );
  assert.equal(
    hideCourseAssessmentPinyin("xíngli", { hideStandalonePinyin: true }),
    "",
  );
});

test("sends translation and essay answers for teacher grading even when reference keys exist", () => {
  assert.deepEqual(
    gradeCourseAssessmentAnswer(
      "TRANSLATION_ZH_VI",
      { answerKey: "你好", acceptedAnswers: ["您好"] },
      " 您好 ",
      2,
    ),
    { score: null, isGraded: false },
  );
  assert.deepEqual(
    gradeCourseAssessmentAnswer("TRANSLATION_VI_ZH", { answerKey: "你好" }, "你好", 2),
    { score: null, isGraded: false },
  );
  assert.deepEqual(
    gradeCourseAssessmentAnswer("ESSAY", { answerKey: "Bài mẫu" }, "Bài làm", 2),
    { score: null, isGraded: false },
  );
  assert.deepEqual(
    gradeCourseAssessmentAnswer("PINYIN_FILL", { answerKey: "急" }, "急", 2),
    { score: 2, isGraded: true },
  );
});

test("counts answered questions in the translation and essay sections as pending", () => {
  const [section] = createCourseAssessmentSnapshot([{
    id: "section",
    title: "Dịch và viết",
    description: null,
    stimulus: null,
    questions: [
      {
        id: "zh-vi",
        type: "TRANSLATION_ZH_VI",
        prompt: "Dịch câu này",
        explanation: null,
        points: 1,
        required: true,
        payload: { answerKey: "Đáp án mẫu" },
      },
      {
        id: "vi-zh",
        type: "TRANSLATION_VI_ZH",
        prompt: "Dịch câu này",
        explanation: null,
        points: 1,
        required: true,
        payload: { answerKey: "参考答案" },
      },
      {
        id: "essay",
        type: "ESSAY",
        prompt: "Viết đoạn văn",
        explanation: null,
        points: 1,
        required: true,
        payload: { answerKey: "Bài mẫu" },
      },
    ],
  }]);

  assert.deepEqual(
    calculateCourseAssessmentResult(
      section.questions,
      { "zh-vi": "Bản dịch", "vi-zh": "我的答案", essay: "Bài viết" },
      {},
      50,
    ),
    {
      totalPoints: 3,
      earnedPoints: 0,
      pendingManualCount: 3,
      percentage: null,
      passed: null,
    },
  );
});

test("combines manual partial credit with automatic grades and keeps unanswered manual work pending", () => {
  const [section] = createCourseAssessmentSnapshot([{
    id: "section",
    title: "Viết",
    description: null,
    stimulus: null,
    questions: [
      {
        id: "essay",
        type: "ESSAY",
        prompt: "Viết câu trả lời",
        explanation: null,
        points: 2,
        required: true,
        payload: { rubric: "Đúng ý, diễn đạt rõ." },
      },
      {
        id: "choice",
        type: "SINGLE_CHOICE",
        prompt: "Chọn một đáp án",
        explanation: null,
        points: 1,
        required: true,
        payload: { options: [{ content: "A", isCorrect: true }] },
      },
    ],
  }]);

  assert.deepEqual(
    calculateCourseAssessmentResult(
      section.questions,
      { essay: "Câu trả lời", choice: "A" },
      { essay: 1.5 },
      80,
    ),
    {
      totalPoints: 3,
      earnedPoints: 2.5,
      pendingManualCount: 0,
      percentage: 83.33,
      passed: true,
    },
  );
  assert.deepEqual(
    calculateCourseAssessmentResult(
      section.questions,
      { essay: "Câu trả lời", choice: "A" },
      {},
      80,
    ),
    {
      totalPoints: 3,
      earnedPoints: 1,
      pendingManualCount: 1,
      percentage: null,
      passed: null,
    },
  );
});

test("grades ordering only when every token is in the expected position", () => {
  const payload = { orderedTokens: ["我", "去", "北京"] };

  assert.deepEqual(
    gradeCourseAssessmentAnswer("ORDERING", payload, ["我", "去", "北京"], 3),
    { score: 3, isGraded: true },
  );
  assert.deepEqual(
    gradeCourseAssessmentAnswer("ORDERING", payload, ["北京", "去", "我"], 3),
    { score: 0, isGraded: true },
  );
});

test("accepts alternate sentence forms for ordering questions", () => {
  const payload = {
    orderedTokens: ["老师的话", "你", "听得懂", "吗"],
    acceptedAnswers: ["你听得懂老师的话吗"],
  };

  assert.deepEqual(
    gradeCourseAssessmentAnswer("ORDERING", payload, ["你", "听得懂", "老师的话", "吗"], 1),
    { score: 1, isGraded: true },
  );
  assert.deepEqual(
    gradeCourseAssessmentAnswer("ORDERING", payload, ["老师的话", "吗", "你", "听得懂"], 1),
    { score: 0, isGraded: true },
  );
});

test("reads assessment run settings with five default attempts and rejects malformed values", () => {
  assert.deepEqual(readCourseAssessmentRunSettings({ timing: { durationMinutes: 60 } }), {
    durationMinutes: 60,
    maxAttempts: 5,
    passScore: 50,
    showScore: true,
    showCorrectAnswers: true,
    showExplanations: true,
    autoSubmitOnExpire: true,
  });
  assert.equal(readCourseAssessmentRunSettings({ attempts: { maxAttempts: 0 } }).maxAttempts, 0);
  assert.throws(() => readCourseAssessmentRunSettings({ attempts: { maxAttempts: -1 } }));
});

test("formats global question numbers without repeating numbers already in prompts", () => {
  assert.equal(
    formatCourseAssessmentQuestionPrompt("Câu 45. Wǒ de xíng (lǐ) zài nǎr?", 45),
    "Câu 45. Wǒ de xíng (lǐ) zài nǎr?",
  );
  assert.equal(
    formatCourseAssessmentQuestionPrompt("Chọn đáp án đúng.", 45),
    "Câu 45. Chọn đáp án đúng.",
  );
});

test("validates submitted answers against the question's own options and tokens", () => {
  assert.deepEqual(
    parseCourseAssessmentAnswerResponse("SINGLE_CHOICE", { options: [{ content: "A" }] }, "A"),
    { ok: true, data: "A" },
  );
  assert.equal(parseCourseAssessmentAnswerResponse("SINGLE_CHOICE", { options: [{ content: "A" }] }, "B").ok, false);
  assert.deepEqual(
    parseCourseAssessmentAnswerResponse("ORDERING", { orderedTokens: ["我", "去"] }, ["去", "我"]),
    { ok: true, data: ["去", "我"] },
  );
  assert.equal(parseCourseAssessmentAnswerResponse("ORDERING", { orderedTokens: ["我", "去"] }, ["我", "北京"]).ok, false);
});

test("snapshots preserve question data and shuffle ordering tokens for the student view", () => {
  const [section] = createCourseAssessmentSnapshot([{
    id: "section",
    title: "Sắp xếp",
    description: null,
    stimulus: null,
    questions: [{
      id: "question",
      type: "ORDERING",
      prompt: "Sắp xếp câu",
      explanation: null,
      points: 1,
      required: true,
      payload: { orderedTokens: ["我", "去", "北京"] },
    }],
  }]);

  assert.deepEqual(section.questions[0].payload.orderedTokens, ["我", "去", "北京"]);
  assert.deepEqual(
    [...section.questions[0].payload.displayTokens].sort(),
    [...section.questions[0].payload.orderedTokens].sort(),
  );
});
