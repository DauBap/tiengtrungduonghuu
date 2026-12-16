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

function suggestedAnswer() {
  return {
    hanzi: "我正在学习中文，希望以后能说得更好。",
    pinyin: "Wǒ zhèngzài xuéxí Zhōngwén, xīwàng yǐhòu néng shuō de gèng hǎo.",
    meaning: "Tôi đang học tiếng Trung, hy vọng sau này có thể nói tốt hơn.",
  };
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
    suggestedAnswer: suggestedAnswer(),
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
  assert.deepEqual(grade.suggestedAnswer, suggestedAnswer());
});

test("text-only grades exclude pronunciation and fluency from the denominator", () => {
  const answer = "我叫小明。";
  const grade = normalizeGeminiGrade({
    status: "graded",
    transcript: "",
    ungradableReason: "",
    overallFeedback: "Câu trả lời rõ ràng.",
    suggestedAnswer: suggestedAnswer(),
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
    suggestedAnswer: suggestedAnswer(),
  }, "voice");

  assert.equal(grade.totalScore, null);
  assert.equal(grade.totalMaxScore, null);
  assert.equal(grade.pronunciation, null);
  assert.deepEqual(grade.suggestedAnswer, suggestedAnswer());
});

test("rejects a criterion score above its rubric maximum", () => {
  assert.throws(() => normalizeGeminiGrade({
    status: "graded",
    transcript: "你好",
    ungradableReason: "",
    overallFeedback: "Đánh giá.",
    suggestedAnswer: suggestedAnswer(),
    pronunciation: category(26),
    fluency: category(20),
    grammar: category(20),
    vocabulary: category(15),
    content: category(20),
  }, "voice"), GeminiGradingError);
});

test("requires a complete AI suggested answer", () => {
  const answer = suggestedAnswer();
  assert.throws(() => normalizeGeminiGrade({
    status: "ungradable",
    transcript: "",
    ungradableReason: "Audio quá nhỏ.",
    overallFeedback: "Hãy ghi âm lại.",
    suggestedAnswer: {
      pinyin: answer.pinyin,
      meaning: answer.meaning,
    },
  }, "voice"), GeminiGradingError);
});
