import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseRandomQuestion,
  filterQuestionsForEnrolledLevels,
} from "./ai-practice-question-selection";

const questions = [{ id: "first" }, { id: "second" }];
const questionsByLevel = [
  { id: "one", level: "HSK 1" },
  { id: "two", level: "HSK 2" },
  { id: "three", level: "HSK 3" },
];

test("keeps questions for all enrolled levels", () => {
  assert.deepEqual(
    filterQuestionsForEnrolledLevels(questionsByLevel, ["HSK 1", "HSK 3"]),
    [questionsByLevel[0], questionsByLevel[2]],
  );
});

test("keeps the full question bank when no supported HSK level is enrolled", () => {
  assert.deepEqual(filterQuestionsForEnrolledLevels(questionsByLevel, []), questionsByLevel);
});

test("chooses a random question other than the current one when possible", () => {
  assert.deepEqual(chooseRandomQuestion(questions, "first", () => 0), { id: "second" });
});

test("returns the only question when it cannot avoid the current one", () => {
  assert.deepEqual(chooseRandomQuestion([questions[0]], "first", () => 0), { id: "first" });
});

test("chooses unseen questions until the pool has been exhausted, then starts over", () => {
  assert.deepEqual(chooseRandomQuestion(questions, ["first"], () => 0), { id: "second" });
  assert.deepEqual(
    chooseRandomQuestion(questions, ["first", "second"], () => 0),
    { id: "first" },
  );
});

test("returns null when the question bank is empty", () => {
  assert.equal(chooseRandomQuestion([]), null);
});
