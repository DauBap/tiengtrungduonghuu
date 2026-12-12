import assert from "node:assert/strict";
import test from "node:test";
import {
  GeminiGradingError,
  getOutputText,
  normalizeGeminiGrade,
} from "./gemini-hskk-grader.server";

function category(score: number) {
  return { score, feedback: "Đánh giá có căn cứ.", errors: [] };
}

test("extracts result text from the wrapped Interactions API response", () => {
  const output = '{"status":"graded"}';
  assert.equal(getOutputText({ interaction: { output_text: output } }), output);
});

test("extracts result text from model output steps", () => {
  const output = '{"status":"graded"}';
  assert.equal(
    getOutputText({
      interaction: {
        steps: [{ type: "model_output", content: [{ type: "text", text: output }] }],
      },
    }),
    output,
  );
});

test("voice grades include all five rubric categories and total 100 points", () => {
  const grade = normalizeGeminiGrade({
    status: "graded",
    transcript: "我叫小明。",
    ungradableReason: "",
    overallFeedback: "Tiếp tục luyện tập.",
    pronunciation: category(20),
    fluency: category(16),
    grammar: category(18),
    vocabulary: category(13),
    content: category(17),
  }, "voice");

  assert.equal(grade.totalScore, 84);
  assert.equal(grade.totalMaxScore, 100);
  assert.equal(grade.pronunciation?.maxScore, 25);
  assert.equal(grade.fluency?.maxScore, 20);
});

test("text-only grades exclude pronunciation and fluency from the denominator", () => {
  const answer = "我叫小明。";
  const grade = normalizeGeminiGrade({
    status: "graded",
    transcript: "",
    ungradableReason: "",
    overallFeedback: "Câu trả lời rõ ràng.",
    grammar: category(18),
    vocabulary: category(12),
    content: category(16),
  }, "text", answer);

  assert.equal(grade.transcript, answer);
  assert.equal(grade.pronunciation, null);
  assert.equal(grade.fluency, null);
  assert.equal(grade.totalScore, 46);
  assert.equal(grade.totalMaxScore, 55);
});

test("ungradable voice responses do not produce a score", () => {
  const grade = normalizeGeminiGrade({
    status: "ungradable",
    transcript: "[không nghe rõ]",
    ungradableReason: "Audio quá nhỏ.",
    overallFeedback: "Hãy ghi âm lại.",
  }, "voice");

  assert.equal(grade.totalScore, null);
  assert.equal(grade.totalMaxScore, null);
  assert.equal(grade.pronunciation, null);
});

test("rejects a criterion score above its rubric maximum", () => {
  assert.throws(() => normalizeGeminiGrade({
    status: "graded",
    transcript: "你好",
    ungradableReason: "",
    overallFeedback: "Đánh giá.",
    pronunciation: category(26),
    fluency: category(20),
    grammar: category(20),
    vocabulary: category(15),
    content: category(20),
  }, "voice"), GeminiGradingError);
});
