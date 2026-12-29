import assert from "node:assert/strict";
import test from "node:test";
import hsk1PracticeSource from "../content/hsk1-practice.json";
import hsk2PracticeSource from "../content/hsk2-practice.json";
import hsk3PracticeSource from "../content/hsk3-practice.json";
import hsk4PracticeSource from "../content/hsk4-practice.json";
import {
  getHskPracticeIndex,
  getHskPracticeSlotFeedback,
  hskPracticeContentSchema,
  hskPracticeProgressSchema,
  hskPracticeSectionSchema,
  hskPracticeWrittenSubmitSchema,
  HSK_PRACTICE_COURSES,
  isHskPracticeProgressWithinLessonCount,
} from "./hsk-practice";

const validProgress = {
  name: "Nguyễn An",
  cur: 0,
  l: {
    "0": {
      a: {
        "0-0-0": "2",
        "4-2-t": "我叫安",
      },
      done: false,
    },
  },
  py: false,
};

test("validates HSK 1–4 exercise datasets against their course coverage", () => {
  const datasets = [
    ["HSK1-3.0", hsk1PracticeSource],
    ["HSK2-3.0", hsk2PracticeSource],
    ["HSK3-3.0", hsk3PracticeSource],
    ["HSK4-3.0", hsk4PracticeSource],
  ] as const;

  for (const [courseCode, source] of datasets) {
    const parsed = hskPracticeContentSchema.parse(source);
    assert.equal(parsed.L.length, HSK_PRACTICE_COURSES[courseCode].lessonCount);
  }
});

test("validates answer shapes and blank counts used by the shared renderer", () => {
  const datasets = [hsk1PracticeSource, hsk2PracticeSource, hsk3PracticeSource, hsk4PracticeSource];

  for (const source of datasets) {
    const parsed = hskPracticeContentSchema.parse(source);
    for (const lesson of parsed.L) {
      for (const section of lesson.s) {
        for (const item of section.items) {
          if (section.t === "mc" || section.t === "nghe") {
            assert.ok(Array.isArray(item.o));
            assert.ok(typeof item.a === "number" && item.a >= 0 && item.a < item.o.length);
          } else if (section.t === "sel") {
            assert.ok(Array.isArray(section.bank));
            assert.ok(Array.isArray(item.a));
            assert.equal((item.q?.match(/\{B\}/g) ?? []).length, item.a.length);
          } else if (section.t === "ord") {
            assert.ok(Array.isArray(item.w));
            assert.ok(Array.isArray(item.ok));
          }
        }
      }
    }
  }
});

test("maps lesson rank only for supplied HSK 3.0 courses", () => {
  assert.equal(getHskPracticeIndex("HSK2-3.0", 15), 14);
  assert.equal(getHskPracticeIndex("HSK3-3.0", 18), 17);
  assert.equal(getHskPracticeIndex("HSK4-3.0", 20), 19);
  assert.equal(getHskPracticeIndex("HSK2-2.0", 1), null);
  assert.equal(getHskPracticeIndex("HSK4-3.0", 21), null);
});

test("accepts progress for a lesson with selected and written answers", () => {
  assert.equal(hskPracticeProgressSchema.safeParse(validProgress).success, true);
});

test("rejects progress with a lesson outside the HSK 1–4 range", () => {
  assert.equal(
    hskPracticeProgressSchema.safeParse({ ...validProgress, cur: 20 }).success,
    false,
  );
});

test("rejects saved progress that points beyond the current course lesson count", () => {
  assert.equal(isHskPracticeProgressWithinLessonCount({
    ...validProgress,
    cur: 17,
    l: { "17": { a: {}, done: false } },
  }, 15), false);
});

test("rejects oversized written answers", () => {
  const result = hskPracticeProgressSchema.safeParse({
    ...validProgress,
    l: {
      "0": {
        a: { "4-2-t": "答".repeat(5_001) },
        done: false,
      },
    },
  });
  assert.equal(result.success, false);
});

test("returns immediate correctness for selected HSK answers", () => {
  const section = [
    hskPracticeSectionSchema.parse({ t: "mc", h: "Choose", items: [{ a: 1, o: ["A", "B"] }] }),
    hskPracticeSectionSchema.parse({ t: "sel", h: "Fill", items: [{ a: [["好", "不错"]] }] }),
    hskPracticeSectionSchema.parse({ t: "ord", h: "Order", items: [{ w: ["我", "好"], ok: ["我好"] }] }),
    hskPracticeSectionSchema.parse({ t: "qa", h: "Write", items: [{ m: "sample" }] }),
  ];

  assert.deepEqual(getHskPracticeSlotFeedback(section[0], section[0].items[0], 0, "0"), {
    correct: false,
    expectedAnswer: "B",
  });
  assert.deepEqual(getHskPracticeSlotFeedback(section[1], section[1].items[0], 0, "好"), {
    correct: true,
    expectedAnswer: "好",
  });
  assert.equal(getHskPracticeSlotFeedback(section[2], section[2].items[0], 0, "0"), null);
  assert.deepEqual(getHskPracticeSlotFeedback(section[2], section[2].items[0], 0, "0,1"), {
    correct: true,
    expectedAnswer: "我好",
  });
  assert.equal(getHskPracticeSlotFeedback(section[3], section[3].items[0], 0, "written"), null);
});

test("validates written HSK section submissions", () => {
  assert.equal(hskPracticeWrittenSubmitSchema.safeParse({
    intent: "submit-written",
    courseId: "course-1",
    lessonId: "lesson-1",
    sectionIndex: 2,
    answers: ["answer"],
  }).success, true);
  assert.equal(hskPracticeWrittenSubmitSchema.safeParse({
    intent: "submit-written",
    courseId: "course-1",
    lessonId: "lesson-1",
    sectionIndex: 2,
    answers: ["x".repeat(5_001)],
  }).success, false);
});
