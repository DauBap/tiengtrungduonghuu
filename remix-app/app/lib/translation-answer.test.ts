import assert from "node:assert/strict";
import test from "node:test";

import { suggestTranslationAnswerCorrect } from "./translation-answer";

test("translation suggestions ignore case, punctuation, and repeated whitespace", () => {
  assert.equal(suggestTranslationAnswerCorrect("Tôi thích học tiếng Trung!", "tôi thích học tiếng trung。"), true);
});

test("suggestions compare Chinese HSK answers while ignoring punctuation and spacing", () => {
  assert.equal(
    suggestTranslationAnswerCorrect("现在白家月在北京。", "她现在在北京"),
    false,
  );
  assert.equal(
    suggestTranslationAnswerCorrect("她现在在北京。", "她现在在北京"),
    true,
  );
});

test("translation suggestions still require the same words and accents", () => {
  assert.equal(suggestTranslationAnswerCorrect("Tôi thích học tiếng Anh", "Tôi thích học tiếng Trung"), false);
  assert.equal(suggestTranslationAnswerCorrect("Toi thich hoc tieng Trung", "Tôi thích học tiếng Trung"), false);
});

test("translation suggestions accept configured alternative answers", () => {
  assert.equal(
    suggestTranslationAnswerCorrect("Tôi yêu thích học tiếng Trung!", "Tôi thích học tiếng Trung", ["Tôi yêu thích học tiếng Trung"]),
    true,
  );
});

test("translation suggestions are unavailable when either answer is blank", () => {
  assert.equal(suggestTranslationAnswerCorrect("", "Tôi thích học tiếng Trung"), null);
  assert.equal(suggestTranslationAnswerCorrect("Tôi thích học tiếng Trung", "   "), null);
});
