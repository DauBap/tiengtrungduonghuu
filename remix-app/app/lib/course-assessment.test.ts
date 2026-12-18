import assert from "node:assert/strict";
import test from "node:test";
import {
  createCourseAssessmentSnapshot,
  calculateCourseAssessmentResult,
  formatCourseAssessmentQuestionPrompt,
  gradeCourseAssessmentAnswer,
  parseCourseAssessmentAnswerResponse,
  readCourseAssessmentRunSettings,
} from "./course-assessment";

test("auto-grades accepted translation answers and defers questions without a key", () => {
  assert.deepEqual(
    gradeCourseAssessmentAnswer(
      "TRANSLATION_ZH_VI",
      { answerKey: "你好", acceptedAnswers: ["您好"] },
      " 您好 ",
      2,
    ),
    { score: 2, isGraded: true },
  );
  assert.deepEqual(
    gradeCourseAssessmentAnswer("TRANSLATION_VI_ZH", {}, "你好", 2),
    { score: null, isGraded: false },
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

test("reads assessment run settings with defaults and rejects malformed values", () => {
  assert.deepEqual(readCourseAssessmentRunSettings({ timing: { durationMinutes: 60 } }), {
    durationMinutes: 60,
    maxAttempts: 1,
    passScore: 50,
    showScore: true,
    showCorrectAnswers: true,
    showExplanations: true,
    autoSubmitOnExpire: true,
  });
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
