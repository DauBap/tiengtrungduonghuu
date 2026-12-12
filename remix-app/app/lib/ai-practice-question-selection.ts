export function chooseRandomQuestion<T extends { id: string }>(
  questions: readonly T[],
  excludedIds?: string | readonly string[] | null,
  random: () => number = Math.random,
): T | null {
  const excluded = new Set(
    typeof excludedIds === "string" ? [excludedIds] : excludedIds ?? [],
  );
  const unseenQuestions = excluded.size
    ? questions.filter((question) => !excluded.has(question.id))
    : questions;
  const candidates = unseenQuestions.length > 0 ? unseenQuestions : questions;

  if (candidates.length === 0) return null;

  const index = Math.min(
    Math.max(Math.floor(random() * candidates.length), 0),
    candidates.length - 1,
  );
  return candidates[index] ?? null;
}
