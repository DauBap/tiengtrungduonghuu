import assert from "node:assert/strict";
import test from "node:test";
import { getRadicalExamples, parseMasteredRadicalIds, RADICALS } from "./radicals";

test("radical examples match only listed characters and keep their HSK level", () => {
  const radical = RADICALS.find(({ id }) => id === "r_ren");
  assert.ok(radical);

  const examples = getRadicalExamples(radical, [
    {
      id: "hsk1-you",
      hskLevel: 1,
      courseCode: "HSK1-3.0",
      hskLabel: "HSK 1 · 3.0",
      lesson: 1,
      lessonTitle: "Chào hỏi",
      chinese: "你们",
      pinyin: "nǐmen",
      translation: "các bạn",
      audioUrl: null,
    },
    {
      id: "hsk2-tian",
      hskLevel: 2,
      courseCode: "HSK2-3.0",
      hskLabel: "HSK 2 · 3.0",
      lesson: 2,
      lessonTitle: "Thời gian",
      chinese: "明天",
      pinyin: "míngtiān",
      translation: "ngày mai",
      audioUrl: null,
    },
  ]);

  assert.equal(examples.length, 1);
  assert.equal(examples[0].hskLevel, 1);
  assert.equal(examples[0].matchedCharacter, "你");
});

test("radical examples keep HSK 2.0 and 3.0 courses separate", () => {
  const radical = RADICALS.find(({ id }) => id === "r_ren");
  assert.ok(radical);

  const examples = getRadicalExamples(radical, [
    {
      id: "hsk5-v2",
      hskLevel: 5,
      courseCode: "HSK5-2.0",
      hskLabel: "HSK 5 · 2.0",
      lesson: 1,
      lessonTitle: "Bài 1",
      chinese: "你",
      pinyin: "nǐ",
      translation: "bạn",
      audioUrl: null,
    },
    {
      id: "hsk5-v3",
      hskLevel: 5,
      courseCode: "HSK5-3.0",
      hskLabel: "HSK 5 · 3.0",
      lesson: 1,
      lessonTitle: "Bài 1",
      chinese: "你",
      pinyin: "nǐ",
      translation: "bạn",
      audioUrl: null,
    },
  ]);

  assert.deepEqual(examples.map(({ courseCode }) => courseCode), ["HSK5-2.0", "HSK5-3.0"]);
});

test("mastered radical progress rejects malformed data and unknown IDs", () => {
  assert.deepEqual(parseMasteredRadicalIds(null), []);
  assert.deepEqual(
    parseMasteredRadicalIds('["r_ren","r_ren","not-a-radical",4]'),
    ["r_ren"],
  );
  assert.throws(() => parseMasteredRadicalIds("{}"), /danh sách/);
});

test("mastered radical progress migrates legacy IDs to matching HSK records", () => {
  const legacyRadical = RADICALS.find(({ id }) => id === "r_ren");
  assert.ok(legacyRadical);
  const importedRadicals = [1, 2].map((hskLevel) => ({
    ...legacyRadical,
    id: `radical_hsk${hskLevel}_4ebb`,
    hskLevel,
  }));

  assert.deepEqual(
    parseMasteredRadicalIds('["r_ren"]', importedRadicals),
    importedRadicals.map(({ id }) => id),
  );
});
