export type HskkErrorSeverity = "serious" | "minor";

export type HskkGradingError = {
  severity: HskkErrorSeverity;
  observed: string;
  correction: string;
  explanation: string;
};

export type HskkCriterionResult = {
  score: number;
  maxScore: number;
  feedback: string;
  errors: HskkGradingError[];
};

export type HskkSuggestedAnswer = {
  hanzi: string;
  pinyin: string;
  meaning: string;
};

export type HskkGradeResult = {
  mode: "voice" | "text";
  status: "graded" | "ungradable";
  transcript: string;
  totalScore: number | null;
  totalMaxScore: number | null;
  pronunciation: HskkCriterionResult | null;
  fluency: HskkCriterionResult | null;
  grammar: HskkCriterionResult | null;
  vocabulary: HskkCriterionResult | null;
  content: HskkCriterionResult | null;
  suggestedAnswer: HskkSuggestedAnswer | null;
  overallFeedback: string;
  ungradableReason: string;
};

export const MAX_AUDIO_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_GEMINI_REQUEST_BYTES = 10 * 1024 * 1024;
