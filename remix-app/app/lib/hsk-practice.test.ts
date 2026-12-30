import assert from "node:assert/strict";
import test from "node:test";
import hsk1PracticeSource from "../content/hsk1-practice.json";
import hsk2PracticeSource from "../content/hsk2-practice.json";
import hsk3PracticeSource from "../content/hsk3-practice.json";
import hsk4PracticeSource from "../content/hsk4-practice.json";
import {
  getHskPracticeIndex,
  getHskPracticeOptions,
  getHskPracticePrompt,
  getHskPracticeSlotFeedback,
  hskPracticeAdminLessonSchema,
  hskPracticeContentSchema,
  hskPracticeLessonSchema,
  hskPracticeProgressSchema,
  hskPracticeSectionSchema,
  hskPracticeWrittenSubmitSchema,
  HSK_PRACTICE_COURSES,
  isHskPracticeProgressWithinLessonCount,
} from "./hsk-practice";
import { buildHskPracticeSectionRows } from "./hsk-practice.server";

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

test("uses the Vietnamese prompt when a question has no primary text", () => {
  assert.deepEqual(getHskPracticePrompt({ q: "", vi: "“cảm ơn” viết là:" }), {
    text: "“cảm ơn” viết là:",
    showPinyin: false,
    supportingText: null,
  });
  assert.deepEqual(getHskPracticePrompt({ q: "好", vi: "nghĩa là gì?" }), {
    text: "好",
    showPinyin: true,
    supportingText: "nghĩa là gì?",
  });
  assert.equal(getHskPracticePrompt({}), null);
});

test("renders choices stored on each HSK2 lesson 11 dialogue question", () => {
  const lesson = hskPracticeContentSchema.parse(hsk2PracticeSource).L[10];
  assert.ok(lesson);
  const section = lesson.s.find(({ h }) => h.includes("完成对话"));
  assert.ok(section);
  assert.equal(section.t, "sel");
  assert.deepEqual(section.bank, []);

  const expected = [
    { options: ["开着", "坐着", "拿着"], answer: "拿着" },
    { options: ["开着", "坐着", "拿着"], answer: "坐着" },
    { options: ["开着", "坐着", "拿着"], answer: "开着" },
    { options: ["下着雨", "红色的衣服", "开着没有"], answer: "红色的衣服" },
    { options: ["下着雨", "红色的衣服", "开着没有"], answer: "下着雨" },
    { options: ["下着雨", "红色的衣服", "开着没有"], answer: "开着没有" },
    { options: ["最想去西安旅游", "最喜欢白色", "最好吃"], answer: "最好吃" },
    { options: ["最想去西安旅游", "最喜欢白色", "最好吃"], answer: "最想去西安旅游" },
    { options: ["最想去西安旅游", "最喜欢白色", "最好吃"], answer: "最喜欢白色" },
  ];
  assert.equal(section.items.length, expected.length);
  section.items.forEach((item, index) => {
    const expectedQuestion = expected[index];
    assert.ok(expectedQuestion);
    assert.deepEqual(getHskPracticeOptions(section, item), expectedQuestion.options);
    assert.deepEqual(item.a, [[expectedQuestion.answer]]);
  });
});

test("falls back to the section word bank when a question has no local choices", () => {
  assert.deepEqual(
    getHskPracticeOptions({ bank: ["开着", "坐着"] }, { bk: [] }),
    ["开着", "坐着"],
  );
  assert.deepEqual(
    getHskPracticeOptions({ bank: ["section option"] }, { bk: ["question option"] }),
    ["question option"],
  );
});

test("admin editor validation preserves every existing lesson and rejects broken answer data", () => {
  const datasets = [hsk1PracticeSource, hsk2PracticeSource, hsk3PracticeSource, hsk4PracticeSource];

  for (const source of datasets) {
    const parsed = hskPracticeContentSchema.parse(source);
    for (const lesson of parsed.L) {
      assert.equal(hskPracticeAdminLessonSchema.safeParse(lesson).success, true);
    }
  }

  const firstLesson = hskPracticeContentSchema.parse(hsk1PracticeSource).L[0];
  assert.ok(firstLesson);
  const invalidLesson = structuredClone(firstLesson);
  const multipleChoice = invalidLesson.s.find((section) => section.t === "mc");
  assert.ok(multipleChoice);
  multipleChoice.items[0].a = 99;
  assert.equal(hskPracticeAdminLessonSchema.safeParse(invalidLesson).success, false);
});

test("stores questions as ordered typed rows and keeps section settings separate", () => {
  const lesson = {
    t: "Bài thử",
    vi: "Bài kiểm tra",
    V: [],
    s: [
      { t: "mc", h: "Trắc nghiệm", g: 2, items: [{ q: "Q1", o: ["A", "B"], a: 1 }] },
      { t: "sel", h: "Điền từ", bank: ["词"], items: [{ q: "{B}", a: [["词"]] }] },
      { t: "ord", h: "Sắp xếp", items: [{ w: ["我", "好"], ok: ["我好"] }] },
      { t: "qa", h: "Tự luận", items: [{ q: "Q4", m: "Đáp án mẫu" }] },
      { t: "nghe", h: "Nghe", items: [{ q: "Q5", o: ["A", "B"], a: 0 }] },
    ],
  };
  const rows = buildHskPracticeSectionRows(
    "HSK1-3.0",
    0,
    hskPracticeLessonSchema.parse(lesson),
  );

  assert.deepEqual(rows.sections.map((section) => section.type), ["MC", "SEL", "ORD", "QA", "NGHE"]);
  assert.deepEqual(rows.questions.map((question) => [question.type, question.order]), [
    ["MC", 0],
    ["SEL", 0],
    ["ORD", 0],
    ["QA", 0],
    ["NGHE", 0],
  ]);
  assert.deepEqual(rows.sections[0].settings, { g: 2 });
  assert.deepEqual(rows.sections[1].settings, { bank: ["词"] });
  assert.deepEqual(rows.questions[0].content, { q: "Q1", o: ["A", "B"], a: 1 });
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
