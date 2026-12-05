import { pinyin } from "pinyin-pro";

const chineseDigits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
const numberUnits = ["", "十", "百", "千"];
const largeNumberUnits = ["", "万", "亿"];

function numberGroupToChinese(value: number) {
  const digits = String(value).padStart(4, "0");
  let result = "";
  let needsZero = false;

  for (let index = 0; index < digits.length; index += 1) {
    const digit = Number(digits[index]);
    const unit = numberUnits[digits.length - index - 1];
    if (digit === 0) {
      if (result && digits.slice(index + 1).split("").some((next) => next !== "0")) needsZero = true;
      continue;
    }
    if (needsZero) result += "零";
    needsZero = false;
    if (!(digit === 1 && unit === "十" && !result)) result += chineseDigits[digit];
    result += unit;
  }
  return result;
}

function integerToChinese(value: string) {
  const normalized = value.replace(/^0+(?=\d)/, "");
  if (normalized === "0") return chineseDigits[0];
  if (normalized.length > 12) return Array.from(normalized, (digit) => chineseDigits[Number(digit)]).join("");

  const groups: number[] = [];
  for (let end = normalized.length; end > 0; end -= 4) {
    groups.push(Number(normalized.slice(Math.max(0, end - 4), end)));
  }

  let result = "";
  let pendingZero = false;
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    const group = groups[index];
    if (group === 0) {
      if (result) pendingZero = true;
      continue;
    }
    if ((pendingZero || (result && group < 1000)) && !result.endsWith("零")) result += "零";
    result += numberGroupToChinese(group) + largeNumberUnits[index];
    pendingZero = false;
  }
  return result;
}

function normalizeSpokenNumbers(text: string) {
  const normalizedText = text.replace(/[０-９]/gu, (digit) => String(digit.charCodeAt(0) - "０".charCodeAt(0)));
  return normalizedText.replace(/\d{1,3}(?:[,，]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g, (number, offset: number, source: string) => {
    const normalizedNumber = number.replace(/[,，]/g, "");
    if (normalizedNumber.includes(".")) {
      const [integer, decimal] = normalizedNumber.split(".");
      return `${integerToChinese(integer)}点${Array.from(decimal, (digit) => chineseDigits[Number(digit)]).join("")}`;
    }

    const nextCharacter = source[offset + number.length] ?? "";
    if (/^\d{4}$/.test(normalizedNumber) && nextCharacter === "年") {
      return Array.from(normalizedNumber, (digit) => chineseDigits[Number(digit)]).join("");
    }

    return integerToChinese(normalizedNumber);
  });
}

function normalizeSyllable(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-züv]/g, "")
    .replaceAll("ü", "u")
    .replaceAll("v", "u");
}

function normalizePinyinDisplay(value: string) {
  return value
    .replaceAll("ü", "v")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[1-5]/g, "")
    .replace(/[^a-zv]/g, "");
}

function textToToneMarkedPinyin(value: string) {
  const normalizedValue = normalizeSpokenNumbers(value);
  if (!/\p{Script=Han}/u.test(normalizedValue)) {
    return normalizedValue.match(/[\p{L}üv]+[1-5]?/giu) ?? [];
  }

  return pinyin(normalizedValue, { type: "array", toneType: "symbol" })
    .filter((syllable) => normalizeSyllable(syllable));
}

export function toPinyinText(value: string) {
  const normalizedValue = normalizeSpokenNumbers(value);
  if (!/\p{Script=Han}/u.test(normalizedValue)) {
    return (normalizedValue.match(/[\p{L}üv]+[1-5]?/giu) ?? [])
      .map(normalizePinyinDisplay)
      .filter(Boolean)
      .join(" ");
  }

  return pinyin(normalizedValue, { type: "array", toneType: "none" })
    .map(normalizePinyinDisplay)
    .filter(Boolean)
    .join(" ");
}

export function getPronunciationReferencePinyin(
  scriptParts: readonly { chinese: string; pinyin: string }[],
) {
  return scriptParts
    .map(({ chinese, pinyin }) => {
      const reference = pinyin.trim();
      if (!reference) return toPinyinText(chinese);

      const expectedSyllableCount = textToToneMarkedPinyin(chinese).length;
      return textToToneMarkedPinyin(reference).length === expectedSyllableCount
        ? reference
        : toPinyinText(chinese);
    })
    .filter(Boolean)
    .join(" ");
}

function textToPinyinSyllables(value: string) {
  return textToToneMarkedPinyin(value).map(normalizeSyllable);
}

function normalizePronunciationText(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function pinyinEquivalent(expected: string, actual: string) {
  return expected === actual || (expected === "er" && actual === "liang") || (expected === "liang" && actual === "er");
}

function scoreSyllables(expected: readonly string[], actual: readonly string[]) {
  if (expected.length === 0 || actual.length === 0) return 0;
  let previousRow = Array.from({ length: actual.length + 1 }, (_, index) => index);

  for (let i = 1; i <= expected.length; i += 1) {
    const currentRow = [i];
    for (let j = 1; j <= actual.length; j += 1) {
      currentRow[j] = Math.min(
        currentRow[j - 1] + 1,
        previousRow[j] + 1,
        previousRow[j - 1] + (pinyinEquivalent(expected[i - 1], actual[j - 1]) ? 0 : 1),
      );
    }
    previousRow = currentRow;
  }

  const distance = previousRow[actual.length];
  return Math.max(0, Math.round(((Math.max(expected.length, actual.length) - distance) / Math.max(expected.length, actual.length)) * 100));
}

export function chooseClosestRecognitionCandidate(
  candidates: readonly string[],
  scriptText: string,
  recognizedPrefix = "",
  expectedPinyin?: string,
) {
  if (candidates.length === 0) return "";
  const expected = textToPinyinSyllables(expectedPinyin ?? scriptText);
  const recognizedLength = textToPinyinSyllables(recognizedPrefix).length;
  const remaining = expected.slice(recognizedLength);
  if (remaining.length === 0) return candidates[0];

  return candidates.reduce((best, candidate) => (
    scoreSyllables(remaining, textToPinyinSyllables(candidate))
      > scoreSyllables(remaining, textToPinyinSyllables(best))
      ? candidate
      : best
  ));
}

export function mergeRecognitionTranscript(existingText: string, nextText: string) {
  const existing = existingText.trimEnd();
  const next = nextText.trim();
  if (!existing) return next;
  if (!next) return existing;

  const nextCharacters = Array.from(next);
  const normalizedExisting = Array.from(normalizePronunciationText(existing));
  const normalizedNext = Array.from(normalizePronunciationText(next));
  const maxOverlap = Math.min(normalizedExisting.length, normalizedNext.length);
  let overlap = 0;

  for (let length = maxOverlap; length >= 1; length -= 1) {
    const suffix = normalizedExisting.slice(-length);
    const prefix = normalizedNext.slice(0, length);
    if (suffix.every((character, index) => character === prefix[index])) {
      overlap = length;
      break;
    }
  }

  if (overlap === 0) return `${existing}${next}`;
  return `${existing}${nextCharacters.slice(overlap).join("")}`;
}

export function computePronunciationScore(
  scriptText: string,
  spokenText: string,
  expectedPinyin?: string,
) {
  return scoreSyllables(
    textToPinyinSyllables(expectedPinyin ?? scriptText),
    textToPinyinSyllables(spokenText),
  );
}

export interface PronunciationPinyinComparison {
  scriptPinyin: string | null;
  spokenPinyin: string | null;
  status: "correct" | "incorrect" | "missing" | "extra";
}

export function comparePronunciationPinyin(
  scriptText: string,
  spokenText: string,
  expectedPinyin?: string,
): PronunciationPinyinComparison[] {
  const expectedPinyinSyllables = textToToneMarkedPinyin(expectedPinyin ?? scriptText);
  const actualPinyin = textToToneMarkedPinyin(spokenText);
  const expected = expectedPinyinSyllables.map(normalizeSyllable);
  const actual = actualPinyin.map(normalizeSyllable);
  const distances = Array.from(
    { length: expected.length + 1 },
    () => Array<number>(actual.length + 1).fill(0),
  );

  for (let i = 0; i <= expected.length; i += 1) distances[i][0] = i;
  for (let j = 0; j <= actual.length; j += 1) distances[0][j] = j;

  for (let i = 1; i <= expected.length; i += 1) {
    for (let j = 1; j <= actual.length; j += 1) {
      distances[i][j] = Math.min(
        distances[i - 1][j] + 1,
        distances[i][j - 1] + 1,
        distances[i - 1][j - 1] + (pinyinEquivalent(expected[i - 1], actual[j - 1]) ? 0 : 1),
      );
    }
  }

  const comparison: PronunciationPinyinComparison[] = [];
  let i = expected.length;
  let j = actual.length;
  while (i > 0 || j > 0) {
    if (
      i > 0
      && j > 0
      && pinyinEquivalent(expected[i - 1], actual[j - 1])
      && distances[i][j] === distances[i - 1][j - 1]
    ) {
      comparison.push({ scriptPinyin: expectedPinyinSyllables[i - 1], spokenPinyin: actualPinyin[j - 1], status: "correct" });
      i -= 1;
      j -= 1;
    } else if (i > 0 && j > 0 && distances[i][j] === distances[i - 1][j - 1] + 1) {
      comparison.push({ scriptPinyin: expectedPinyinSyllables[i - 1], spokenPinyin: actualPinyin[j - 1], status: "incorrect" });
      i -= 1;
      j -= 1;
    } else if (i > 0 && distances[i][j] === distances[i - 1][j] + 1) {
      comparison.push({ scriptPinyin: expectedPinyinSyllables[i - 1], spokenPinyin: null, status: "missing" });
      i -= 1;
    } else {
      comparison.push({ scriptPinyin: null, spokenPinyin: actualPinyin[j - 1], status: "extra" });
      j -= 1;
    }
  }
  return comparison.reverse();
}

export interface PronunciationTextComparison {
  scriptCharacter: string | null;
  spokenCharacter: string | null;
  status: "correct" | "incorrect" | "missing" | "extra";
}

export interface PronunciationTextMismatch {
  scriptText: string;
  spokenText: string;
}

export interface PronunciationTextPartComparison {
  scriptText: string;
  comparison: PronunciationTextComparison[];
}

export function groupPronunciationTextMismatches(
  comparison: readonly PronunciationTextComparison[],
): PronunciationTextMismatch[] {
  const mismatches: PronunciationTextMismatch[] = [];
  let current: PronunciationTextMismatch | null = null;

  for (const item of comparison) {
    if (item.status === "correct") {
      if (current) mismatches.push(current);
      current = null;
      continue;
    }

    current ??= { scriptText: "", spokenText: "" };
    current.scriptText += item.scriptCharacter ?? "";
    current.spokenText += item.spokenCharacter ?? "";
  }

  if (current) mismatches.push(current);
  return mismatches;
}

export function comparePronunciationText(
  scriptText: string,
  spokenText: string,
): PronunciationTextComparison[] {
  const expected = Array.from(scriptText.normalize("NFC"));
  const actual = Array.from(spokenText.normalize("NFC"));
  const isIgnorable = (character: string) => /[\p{P}\s]/u.test(character);
  const distances = Array.from(
    { length: expected.length + 1 },
    () => Array<number>(actual.length + 1).fill(0),
  );

  for (let i = 1; i <= expected.length; i += 1) {
    distances[i][0] = distances[i - 1][0] + (isIgnorable(expected[i - 1]) ? 0 : 1);
  }
  for (let j = 1; j <= actual.length; j += 1) {
    distances[0][j] = distances[0][j - 1] + (isIgnorable(actual[j - 1]) ? 0 : 1);
  }

  for (let i = 1; i <= expected.length; i += 1) {
    for (let j = 1; j <= actual.length; j += 1) {
      const expectedIsIgnorable = isIgnorable(expected[i - 1]);
      const actualIsIgnorable = isIgnorable(actual[j - 1]);
      const substitutionCost = expected[i - 1] === actual[j - 1]
        || (expectedIsIgnorable && actualIsIgnorable)
        ? 0
        : expectedIsIgnorable || actualIsIgnorable
          ? Number.POSITIVE_INFINITY
          : 1;

      distances[i][j] = Math.min(
        distances[i - 1][j] + (expectedIsIgnorable ? 0 : 1),
        distances[i][j - 1] + (actualIsIgnorable ? 0 : 1),
        distances[i - 1][j - 1] + substitutionCost,
      );
    }
  }

  const comparison: PronunciationTextComparison[] = [];
  let i = expected.length;
  let j = actual.length;
  while (i > 0 || j > 0) {
    const expectedCharacter = i > 0 ? expected[i - 1] : null;
    const spokenCharacter = j > 0 ? actual[j - 1] : null;
    const expectedIsIgnorable = expectedCharacter !== null && isIgnorable(expectedCharacter);
    const spokenIsIgnorable = spokenCharacter !== null && isIgnorable(spokenCharacter);

    if (
      i > 0
      && j > 0
      && (
        expected[i - 1] === actual[j - 1]
        || (expectedIsIgnorable && spokenIsIgnorable)
      )
      && distances[i][j] === distances[i - 1][j - 1]
    ) {
      comparison.push({
        scriptCharacter: expectedCharacter,
        spokenCharacter,
        status: "correct",
      });
      i -= 1;
      j -= 1;
    } else if (
      i > 0
      && j > 0
      && !expectedIsIgnorable
      && !spokenIsIgnorable
      && distances[i][j] === distances[i - 1][j - 1] + 1
    ) {
      comparison.push({
        scriptCharacter: expectedCharacter,
        spokenCharacter,
        status: "incorrect",
      });
      i -= 1;
      j -= 1;
    } else if (
      i > 0
      && distances[i][j] === distances[i - 1][j] + (expectedIsIgnorable ? 0 : 1)
    ) {
      comparison.push({
        scriptCharacter: expectedCharacter,
        spokenCharacter: null,
        status: expectedIsIgnorable ? "correct" : "missing",
      });
      i -= 1;
    } else {
      comparison.push({
        scriptCharacter: null,
        spokenCharacter,
        status: spokenIsIgnorable ? "correct" : "extra",
      });
      j -= 1;
    }
  }

  return comparison.reverse();
}

export function comparePronunciationTextParts(
  scriptParts: readonly string[],
  spokenText: string,
): PronunciationTextPartComparison[] {
  const parts = scriptParts.map((scriptText) => ({
    scriptText,
    comparison: [] as PronunciationTextComparison[],
    expectedCharacterCount: Array.from(scriptText.normalize("NFC")).length,
  }));
  const comparison = comparePronunciationText(scriptParts.join(""), spokenText);
  let partIndex = 0;
  let expectedCharacterCount = 0;

  for (const item of comparison) {
    while (
      partIndex < parts.length - 1
      && expectedCharacterCount >= parts[partIndex].expectedCharacterCount
      && item.scriptCharacter !== null
    ) {
      partIndex += 1;
      expectedCharacterCount = 0;
    }

    if (parts[partIndex]) {
      parts[partIndex].comparison.push(item);
      if (item.scriptCharacter !== null) expectedCharacterCount += 1;
    }
  }

  return parts.map(({ scriptText, comparison: partComparison }) => ({
    scriptText,
    comparison: partComparison,
  }));
}