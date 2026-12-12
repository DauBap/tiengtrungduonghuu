import { useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { Bot, BookOpen, Loader2, LockKeyhole, Mic, Plus, RotateCcw, Shuffle, Sparkles, Square, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "~/components/layout/app-shell";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Textarea } from "~/components/ui/textarea";
import { requireRole } from "~/lib/session.server";
import { prisma } from "~/lib/prisma.server";
import { speakChinese } from "~/lib/speech";
import { chooseRandomQuestion } from "~/lib/ai-practice-question-selection";
import { MAX_AUDIO_FILE_BYTES, MAX_GEMINI_REQUEST_BYTES } from "~/lib/hskk-grading";
import type { HskkGradeResult } from "~/lib/hskk-grading";
import { encodeMonoPcm16Wav } from "~/lib/audio-wav";
import {
  AI_PRACTICE_DAILY_LIMIT,
  getVietnamUsageDate,
  millisecondsUntilVietnamMidnight,
} from "~/lib/ai-practice-grading-usage";
import {
  getDailyGradingRemaining,
  releaseDailyGradingUse,
  reserveDailyGradingUse,
} from "~/lib/ai-practice-grading-usage.server";
import {
  GeminiGradingError,
  gradeWithGemini,
} from "~/lib/gemini-hskk-grader.server";

type PracticeQuestion = {
  id: string;
  level: string;
  topic: string;
  hanzi: string;
  pinyin: string;
  meaning: string;
};

const HSK_LEVELS = ["HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5"] as const;
type HskLevel = (typeof HSK_LEVELS)[number];
type HskSelection = HskLevel | "ALL";
type HskQuestionCounts = Record<HskSelection, number>;

function isHskLevel(value: string): value is HskLevel {
  return HSK_LEVELS.some((level) => level === value);
}

function isHskSelection(value: string): value is HskSelection {
  return value === "ALL" || isHskLevel(value);
}

function countQuestionsByLevel(questions: readonly PracticeQuestion[]): HskQuestionCounts {
  return {
    ALL: questions.length,
    "HSK 1": questions.filter((question) => question.level === "HSK 1").length,
    "HSK 2": questions.filter((question) => question.level === "HSK 2").length,
    "HSK 3": questions.filter((question) => question.level === "HSK 3").length,
    "HSK 4": questions.filter((question) => question.level === "HSK 4").length,
    "HSK 5": questions.filter((question) => question.level === "HSK 5").length,
  };
}

type ActionData =
  | { intent: "list"; questions: PracticeQuestion[]; count: number; levelCounts: HskQuestionCounts }
  | { intent: "random"; question: PracticeQuestion | null; count: number; level: HskSelection }
  | { intent: "create"; success: true; questions: PracticeQuestion[]; count: number; levelCounts: HskQuestionCounts }
  | { intent: "create"; success: false; error: string }
  | { intent: "grade"; success: true; result: HskkGradeResult; remainingUses?: number; usageDate?: string }
  | { intent: "grade"; success: false; error: string; remainingUses?: number; usageDate?: string }
  | { intent: "error"; error: string };

const QUICK_INSERTS = ["我叫", "我是", "越南人", "。", "，"];
const MAX_RECORDING_SECONDS = 90;
const WAV_SAMPLE_RATE = 16_000;

function CriterionScore({ label, result }: { label: string; result: NonNullable<HskkGradeResult["grammar"]> }) {
  const percentage = Math.round((result.score / result.maxScore) * 100);
  return (
    <article className="space-y-2 border-b pb-4 last:border-b-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-medium">{label}</h3>
        <p className="shrink-0 text-sm font-semibold tabular-nums">
          {result.score} <span className="font-normal text-muted-foreground">/ {result.maxScore}</span>
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={`${label}: ${result.score} trên ${result.maxScore}`}
        aria-valuemin={0}
        aria-valuemax={result.maxScore}
        aria-valuenow={result.score}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${percentage}%` }} />
      </div>
      <p className="text-sm text-muted-foreground">{result.feedback}</p>
      {result.errors.length > 0 && (
        <ul className="space-y-2 pt-1">
          {result.errors.map((error, index) => (
            <li key={`${error.observed}-${index}`} className="rounded-md bg-muted/50 p-3 text-sm">
              <p className="font-medium">
                {error.severity === "serious" ? "Lỗi đáng kể" : "Lỗi nhỏ"}: {error.observed}
              </p>
              <p className="mt-1">Gợi ý sửa: {error.correction}</p>
              <p className="mt-1 text-muted-foreground">{error.explanation}</p>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

async function convertRecordingToWav(recording: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    const outputLength = Math.floor(decoded.length * WAV_SAMPLE_RATE / decoded.sampleRate);
    if (outputLength === 0) throw new Error("Bản ghi không có âm thanh.");

    const channels = Array.from({ length: decoded.numberOfChannels }, (_, channel) =>
      decoded.getChannelData(channel),
    );
    const mono = new Float32Array(outputLength);
    const sourceStep = decoded.sampleRate / WAV_SAMPLE_RATE;

    for (let index = 0; index < outputLength; index += 1) {
      const sourcePosition = index * sourceStep;
      const left = Math.min(Math.floor(sourcePosition), decoded.length - 1);
      const right = Math.min(left + 1, decoded.length - 1);
      const fraction = sourcePosition - left;
      let sum = 0;
      for (const channel of channels) {
        const first = channel[left] ?? 0;
        const second = channel[right] ?? first;
        sum += first + (second - first) * fraction;
      }
      mono[index] = sum / channels.length;
    }

    return new Blob([encodeMonoPcm16Wav(mono, WAV_SAMPLE_RATE)], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}

const QUESTION_SELECT = {
  id: true,
  level: true,
  topic: true,
  hanzi: true,
  pinyin: true,
  meaning: true,
} as const;

function visibleQuestionWhere(ownerId: string) {
  return { OR: [{ ownerId: null }, { ownerId }] };
}

export function meta() {
  return [
    { title: "Hỏi & Đáp AI | TIẾNG TRUNG DƯƠNG HỮU" },
    { name: "description", content: "Luyện trả lời câu hỏi bằng tiếng Trung." },
  ];
}

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["student"]);
  const usageDate = getVietnamUsageDate();
  const [questions, remainingUses] = await Promise.all([
    prisma.aiPracticeQuestion.findMany({
      where: visibleQuestionWhere(user.id),
      select: QUESTION_SELECT,
    }),
    getDailyGradingRemaining(user.id, usageDate),
  ]);
  return {
    user,
    currentQuestion: null,
    questionCount: questions.length,
    levelCounts: countQuestionsByLevel(questions),
    remainingUses,
    usageDate,
  };
}

export async function action({ request }: ActionFunctionArgs): Promise<ActionData> {
  const user = await requireRole(request, ["student"]);
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_GEMINI_REQUEST_BYTES) {
    return { intent: "error", error: "Yêu cầu quá lớn. Hãy ghi âm ngắn hơn rồi thử lại." };
  }

  const formData = await request.formData();
  const intent = String(formData.get("intent") ?? "");

  if (intent === "list") {
    const questions = await prisma.aiPracticeQuestion.findMany({
      where: visibleQuestionWhere(user.id),
      select: QUESTION_SELECT,
      orderBy: [{ ownerId: "asc" }, { createdAt: "desc" }],
    });
    return {
      intent,
      questions,
      count: questions.length,
      levelCounts: countQuestionsByLevel(questions),
    };
  }

  if (intent === "random") {
    const level = String(formData.get("level") ?? "");
    if (!isHskSelection(level)) {
      return { intent, question: null, count: 0, level: "ALL" };
    }
    const questions = await prisma.aiPracticeQuestion.findMany({
      where: {
        ...visibleQuestionWhere(user.id),
        ...(level === "ALL" ? {} : { level }),
      },
      select: QUESTION_SELECT,
    });
    const excludedIds = formData
      .getAll("excludeId")
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .slice(0, 1000);
    return {
      intent,
      question: chooseRandomQuestion(questions, excludedIds),
      count: questions.length,
      level,
    };
  }

  if (intent === "create") {
    const readField = (name: string) => {
      const value = formData.get(name);
      return typeof value === "string" ? value.trim() : "";
    };
    const hanzi = readField("hanzi");
    const pinyin = readField("pinyin");
    const meaning = readField("meaning");
    const topic = readField("topic") || "Luyện tập";
    const level = readField("level");
    const fields = [hanzi, pinyin, meaning, topic];

    if (!isHskLevel(level)) {
      return { intent, success: false, error: "Hãy chọn cấp độ HSK từ 1 đến 5." };
    }
    if (!hanzi || !meaning) {
      return { intent, success: false, error: "Cần nhập câu hỏi tiếng Trung và nghĩa tiếng Việt." };
    }
    if (Array.from(hanzi).length > 300 || pinyin.length > 200 || meaning.length > 500 || topic.length > 100) {
      return { intent, success: false, error: "Một hoặc nhiều nội dung vượt quá độ dài cho phép." };
    }
    if (fields.some((field) => field.includes("\u0000"))) {
      return { intent, success: false, error: "Nội dung câu hỏi chứa ký tự không hợp lệ." };
    }

    await prisma.aiPracticeQuestion.create({
      data: {
        ownerId: user.id,
        level,
        topic,
        hanzi,
        pinyin,
        meaning,
      },
    });
    const questions = await prisma.aiPracticeQuestion.findMany({
      where: visibleQuestionWhere(user.id),
      select: QUESTION_SELECT,
      orderBy: [{ ownerId: "asc" }, { createdAt: "desc" }],
    });
    return {
      intent,
      success: true,
      questions,
      count: questions.length,
      levelCounts: countQuestionsByLevel(questions),
    };
  }

  if (intent === "grade") {
    const questionId = String(formData.get("questionId") ?? "");
    const question = await prisma.aiPracticeQuestion.findFirst({
      where: { id: questionId, ...visibleQuestionWhere(user.id) },
      select: { hanzi: true, pinyin: true, meaning: true, topic: true },
    });
    if (!question) {
      return { intent, success: false, error: "Không tìm thấy câu hỏi này. Hãy chọn lại câu hỏi." };
    }

    const audioEntry = formData.get("audio");
    if (audioEntry !== null && !(audioEntry instanceof File)) {
      return { intent, success: false, error: "Bản ghi âm không hợp lệ." };
    }

    let gradeInput: Parameters<typeof gradeWithGemini>[0];
    if (audioEntry instanceof File) {
      if (formData.get("voiceConsent") !== "true") {
        return { intent, success: false, error: "Cần xác nhận đồng ý gửi bản ghi âm trước khi chấm." };
      }
      if (audioEntry.size === 0 || audioEntry.size > MAX_AUDIO_FILE_BYTES) {
        return { intent, success: false, error: "Bản ghi phải có nội dung và nhỏ hơn 8 MB." };
      }
      if (audioEntry.type !== "audio/wav" && audioEntry.type !== "audio/x-wav") {
        return { intent, success: false, error: "Audio phải ở định dạng WAV. Hãy ghi âm lại bằng trình duyệt." };
      }
      gradeInput = {
        mode: "voice",
        question,
        audio: new Uint8Array(await audioEntry.arrayBuffer()),
      };
    } else {
      const answer = String(formData.get("answerText") ?? "").trim();
      if (!answer) {
        return { intent, success: false, error: "Hãy ghi âm hoặc nhập câu trả lời trước khi chấm." };
      }
      if (Array.from(answer).length > 3000) {
        return { intent, success: false, error: "Câu trả lời tối đa 3.000 ký tự." };
      }
      gradeInput = { mode: "text", question, answer };
    }

    const usageDate = getVietnamUsageDate();
    const reserved = await reserveDailyGradingUse(user.id, usageDate);
    if (!reserved) {
      return {
        intent,
        success: false,
        error: `Bạn đã dùng hết ${AI_PRACTICE_DAILY_LIMIT} lượt chấm hôm nay. Lượt mới được cấp lúc 00:00 giờ Việt Nam.`,
        remainingUses: 0,
        usageDate,
      };
    }

    let reservationActive = true;
    const releaseReservation = async () => {
      if (!reservationActive) return;
      await releaseDailyGradingUse(user.id, usageDate);
      reservationActive = false;
    };

    try {
      const result = await gradeWithGemini(gradeInput);
      if (result.status === "ungradable") {
        await releaseReservation();
      } else {
        reservationActive = false;
      }
      const remainingUses = await getDailyGradingRemaining(user.id, usageDate);
      return { intent, success: true, result, remainingUses, usageDate };
    } catch (error) {
      await releaseReservation();
      const remainingUses = await getDailyGradingRemaining(user.id, usageDate);
      if (error instanceof GeminiGradingError) {
        return { intent, success: false, error: error.message, remainingUses, usageDate };
      }
      throw error;
    }
  }

  return { intent: "error", error: "Thao tác không được hỗ trợ." };
}

export default function StudentAiQaRoute() {
  const {
    user,
    currentQuestion,
    questionCount: initialQuestionCount,
    levelCounts: initialLevelCounts,
    remainingUses: initialRemainingUses,
    usageDate: initialUsageDate,
  } = useLoaderData<typeof loader>();
  const [activeQuestion, setActiveQuestion] = useState<PracticeQuestion | null>(currentQuestion);
  const [selectedHsk, setSelectedHsk] = useState<HskSelection | null>(null);
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [questionCount, setQuestionCount] = useState(initialQuestionCount);
  const [levelCounts, setLevelCounts] = useState(initialLevelCounts);
  const [questionPoolCount, setQuestionPoolCount] = useState(0);
  const [seenQuestionIds, setSeenQuestionIds] = useState<string[]>([]);
  const [remainingUses, setRemainingUses] = useState(initialRemainingUses);
  const [answer, setAnswer] = useState("");
  const [answerMode, setAnswerMode] = useState<"voice" | "text">("voice");
  const [showQuestionHint, setShowQuestionHint] = useState(true);
  const [questionBankOpen, setQuestionBankOpen] = useState(false);
  const [recordingSupported, setRecordingSupported] = useState(false);
  const [recording, setRecording] = useState(false);
  const [processingRecording, setProcessingRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [voiceConsent, setVoiceConsent] = useState(false);
  const [gradeResult, setGradeResult] = useState<HskkGradeResult | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const questionFormRef = useRef<HTMLFormElement>(null);
  const hskSelectorRef = useRef<HTMLElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const voiceUrlRef = useRef<string | null>(null);
  const recordingFailedRef = useRef(false);
  const mountedRef = useRef(true);
  const randomFetcher = useFetcher<typeof action>();
  const bankFetcher = useFetcher<typeof action>();
  const createFetcher = useFetcher<typeof action>();
  const gradeFetcher = useFetcher<typeof action>();

  function releaseVoiceRecording() {
    if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
    voiceUrlRef.current = null;
    setVoiceUrl(null);
    setVoiceBlob(null);
    setVoiceConsent(false);
  }

  function resetPracticeAnswer() {
    setAnswer("");
    releaseVoiceRecording();
    setGradeResult(null);
    setGradeError(null);
  }

  function clearRecordingTimer() {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  }

  useEffect(() => {
    setRecordingSupported(
      typeof navigator !== "undefined"
      && Boolean(navigator.mediaDevices?.getUserMedia)
      && typeof MediaRecorder !== "undefined"
      && typeof AudioContext !== "undefined",
    );
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearRecordingTimer();
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (voiceUrlRef.current) URL.revokeObjectURL(voiceUrlRef.current);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (questionBankOpen && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLInputElement>("input")?.focus();
    } else if (!questionBankOpen && dialog.open) {
      dialog.close();
    }
  }, [questionBankOpen]);

  useEffect(() => {
    const result = randomFetcher.data;
    if (result?.intent !== "random") return;
    const question = result.question;
    setActiveQuestion(question);
    setQuestionPoolCount(result.count);
    resetPracticeAnswer();
    if (!question) {
      setSeenQuestionIds([]);
      toast.error("Chưa có câu hỏi ở cấp độ đã chọn. Hãy chọn cấp khác hoặc thêm câu hỏi.");
      return;
    }
    setSeenQuestionIds((seen) =>
      seen.length >= result.count ? [question.id] : [...seen, question.id],
    );
  }, [randomFetcher.data]);

  useEffect(() => {
    const result = bankFetcher.data;
    if (result?.intent !== "list") return;
    setQuestions(result.questions);
    setQuestionCount(result.count);
    setLevelCounts(result.levelCounts);
  }, [bankFetcher.data]);

  useEffect(() => {
    const result = createFetcher.data;
    if (result?.intent !== "create") return;
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    if (result.success) {
      setQuestions(result.questions);
      setQuestionCount(result.count);
      setLevelCounts(result.levelCounts);
      if (selectedHsk) {
        setQuestionPoolCount(result.levelCounts[selectedHsk]);
      }
      questionFormRef.current?.reset();
      toast.success("Đã lưu câu hỏi vào ngân hàng của bạn.");
    }
  }, [createFetcher.data]);

  useEffect(() => {
    const result = gradeFetcher.data;
    if (result?.intent === "error") {
      setGradeError(result.error);
      setGradeResult(null);
      return;
    }
    if (result?.intent !== "grade") return;
    if (typeof result.remainingUses === "number" && result.usageDate === getVietnamUsageDate()) {
      setRemainingUses(result.remainingUses);
    }
    if (!result.success) {
      setGradeError(result.error);
      setGradeResult(null);
      return;
    }
    setGradeError(null);
    setGradeResult(result.result);
  }, [gradeFetcher.data]);

  useEffect(() => {
    if (initialUsageDate !== getVietnamUsageDate()) {
      setRemainingUses(AI_PRACTICE_DAILY_LIMIT);
    }
  }, [initialUsageDate]);

  useEffect(() => {
    let timeout: number;
    const scheduleReset = () => {
      timeout = window.setTimeout(() => {
        setRemainingUses(AI_PRACTICE_DAILY_LIMIT);
        scheduleReset();
      }, millisecondsUntilVietnamMidnight());
    };
    scheduleReset();
    return () => window.clearTimeout(timeout);
  }, []);

  function openQuestionBank() {
    setQuestionBankOpen(true);
    bankFetcher.submit({ intent: "list" }, { method: "post" });
  }

  function selectHsk(level: HskSelection) {
    setSelectedHsk(level);
    setActiveQuestion(null);
    setQuestionPoolCount(levelCounts[level]);
    setSeenQuestionIds([]);
    resetPracticeAnswer();
  }

  function chooseNextQuestion() {
    if (!selectedHsk) return;
    const formData = new FormData();
    formData.set("intent", "random");
    formData.set("level", selectedHsk);
    seenQuestionIds.forEach((id) => formData.append("excludeId", id));
    randomFetcher.submit(formData, { method: "post" });
  }

  async function startRecording() {
    if (!recordingSupported) {
      toast.error("Trình duyệt này chưa hỗ trợ ghi âm. Bạn có thể chuyển sang nhập văn bản.");
      return;
    }

    let stream: MediaStream | null = null;
    try {
      resetPracticeAnswer();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      recordingChunksRef.current = [];
      recordingFailedRef.current = false;
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordingChunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        recordingFailedRef.current = true;
        clearRecordingTimer();
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setRecording(false);
        toast.error("Ghi âm bị gián đoạn. Hãy thử lại hoặc nhập văn bản.");
      };
      recorder.onstop = async () => {
        clearRecordingTimer();
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (!mountedRef.current || recordingFailedRef.current) return;
        setRecording(false);
        setProcessingRecording(true);
        try {
          const recorded = new Blob(recordingChunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          });
          if (recorded.size === 0) {
            toast.error("Không thu được âm thanh. Hãy kiểm tra micro rồi thử lại.");
            return;
          }
          const wav = await convertRecordingToWav(recorded);
          if (wav.size > MAX_AUDIO_FILE_BYTES) {
            toast.error("Bản ghi vượt quá 8 MB. Hãy ghi câu trả lời ngắn hơn.");
            return;
          }
          releaseVoiceRecording();
          const url = URL.createObjectURL(wav);
          voiceUrlRef.current = url;
          setVoiceUrl(url);
          setVoiceBlob(wav);
          setRecordingSeconds((seconds) => Math.min(seconds, MAX_RECORDING_SECONDS));
        } catch (error) {
          if (!(error instanceof Error)) throw error;
          toast.error("Không xử lý được bản ghi âm. Hãy ghi âm lại hoặc chuyển sang nhập văn bản.");
        } finally {
          if (mountedRef.current) setProcessingRecording(false);
        }
      };
      recorder.start(250);
      setRecordingSeconds(0);
      setRecording(true);
      let elapsedSeconds = 0;
      recordingTimerRef.current = window.setInterval(() => {
        elapsedSeconds += 1;
        setRecordingSeconds(Math.min(elapsedSeconds, MAX_RECORDING_SECONDS));
        if (elapsedSeconds >= MAX_RECORDING_SECONDS && recorder.state === "recording") recorder.stop();
      }, 1000);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setRecording(false);
      if (error instanceof DOMException || error instanceof Error) {
        toast.error("Không truy cập được micro. Hãy cấp quyền ghi âm cho trình duyệt rồi thử lại.");
        return;
      }
      throw error;
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function submitGrade() {
    if (!activeQuestion) {
      toast.error("Chưa có câu hỏi để chấm.");
      return;
    }
    if (answerMode === "voice" && !voiceBlob) {
      toast.error("Hãy ghi âm câu trả lời trước khi chấm.");
      return;
    }
    if (answerMode === "voice" && !voiceConsent) {
      toast.error("Xác nhận gửi bản ghi đến Google Gemini trước khi chấm.");
      return;
    }
    if (answerMode === "text" && !answer.trim()) {
      toast.error("Nhập câu trả lời trước khi chấm.");
      return;
    }

    const formData = new FormData();
    formData.set("intent", "grade");
    formData.set("questionId", activeQuestion.id);
    if (answerMode === "voice" && voiceBlob) {
      formData.set("audio", voiceBlob, "answer.wav");
      formData.set("voiceConsent", "true");
    } else {
      formData.set("answerText", answer.trim());
    }
    setGradeResult(null);
    setGradeError(null);
    gradeFetcher.submit(formData, { method: "post", encType: "multipart/form-data" });
  }

  function insertText(text: string) {
    const textarea = answerRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const nextAnswer = `${answer.slice(0, start)}${text}${answer.slice(end)}`;
    setAnswer(nextAnswer);

    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + text.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  function playQuestion(question: PracticeQuestion) {
    if (!speakChinese(question.hanzi)) {
      toast.error("Trình duyệt hiện không hỗ trợ phát âm.");
    }
  }

  return (
    <AppShell user={user}>
      <div className="-mx-4 sm:-mx-6 lg:-mx-8 lg:-mt-8">
        <header className="sticky top-16 z-20 border-b bg-background lg:top-0">
          <div className="mx-auto flex h-14 max-w-[960px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <h1 className="truncate text-[17px] font-bold text-foreground sm:text-lg">
                Hỏi &amp; Đáp AI
              </h1>
              <span className="hidden rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground sm:inline-flex">
                Mô phỏng HSKK
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div
                title="Đặt lại lúc 00:00 giờ Việt Nam"
                aria-live="polite"
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
                  remainingUses === 0
                    ? "border-destructive/25 bg-destructive/10 text-destructive"
                    : "border-primary/20 bg-primary/10 text-primary"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Còn {remainingUses}/{AI_PRACTICE_DAILY_LIMIT} lượt</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openQuestionBank}
                className="h-8 px-3 text-xs"
              >
                <BookOpen className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Danh sách </span>({questionCount})
              </Button>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[960px] space-y-4 px-4 py-5 sm:px-6">
          <section ref={hskSelectorRef} aria-labelledby="hsk-selection-title">
            <Card className="rounded-2xl">
              <CardHeader className="gap-1 px-5 py-4 sm:px-6">
                <h2 id="hsk-selection-title" className="text-[15px] font-bold text-foreground">
                  Chọn cấp độ HSK
                </h2>
                <p className="text-sm text-muted-foreground">
                  Chọn cấp độ, sau đó lấy một câu hỏi ngẫu nhiên để bắt đầu.
                </p>
              </CardHeader>
              <CardContent className="space-y-4 px-5 pb-5 sm:px-6 sm:pb-6">
                <div role="group" aria-label="Chọn cấp độ HSK" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {HSK_LEVELS.filter((level) => levelCounts[level] > 0).map((level) => (
                    <Button
                      key={level}
                      type="button"
                      variant={selectedHsk === level ? "default" : "outline"}
                      aria-pressed={selectedHsk === level}
                      disabled={randomFetcher.state !== "idle" || recording || processingRecording || gradeFetcher.state !== "idle"}
                      onClick={() => selectHsk(level)}
                      className="h-11 justify-between px-3 hover:bg-primary hover:text-primary-foreground"
                    >
                      <span>{level}</span>
                      <span className="text-xs tabular-nums opacity-75">{levelCounts[level]}</span>
                    </Button>
                  ))}
                  <Button
                    type="button"
                    variant={selectedHsk === "ALL" ? "default" : "outline"}
                    aria-pressed={selectedHsk === "ALL"}
                    disabled={randomFetcher.state !== "idle" || recording || processingRecording || gradeFetcher.state !== "idle"}
                    onClick={() => selectHsk("ALL")}
                    className="h-11 justify-center px-3 text-xs hover:bg-primary hover:text-primary-foreground sm:text-sm"
                  >
                    Tất cả HSK
                    <span className="ml-1.5 tabular-nums opacity-75">{levelCounts.ALL}</span>
                  </Button>
                </div>
                <div className="flex flex-col gap-3 rounded-xl bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted-foreground" aria-live="polite">
                    {!selectedHsk
                      ? "Chưa chọn cấp độ. Chọn HSK 1–5 hoặc tất cả HSK."
                      : questionPoolCount === 0
                        ? `Chưa có câu hỏi ${selectedHsk === "ALL" ? "nào trong ngân hàng" : `ở ${selectedHsk}`}. Hãy thêm câu hỏi hoặc chọn cấp khác.`
                        : `${selectedHsk === "ALL" ? "Toàn bộ ngân hàng" : selectedHsk} có ${questionPoolCount} câu hỏi.`}
                  </p>
                  <Button
                    type="button"
                    onClick={chooseNextQuestion}
                    disabled={!selectedHsk || questionPoolCount === 0 || randomFetcher.state !== "idle" || recording || processingRecording || gradeFetcher.state !== "idle"}
                    className="shrink-0"
                  >
                    {randomFetcher.state !== "idle"
                      ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />Đang lấy câu hỏi...</>
                      : <><Shuffle className="mr-2 h-4 w-4" aria-hidden="true" />{activeQuestion ? "Lấy câu khác" : "Lấy câu hỏi"}</>}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="practice-question-title">
            <Card className="overflow-hidden rounded-2xl">
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-5 py-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h2 id="practice-question-title" className="sr-only">Câu hỏi luyện tập</h2>
                  {activeQuestion ? (
                    <>
                      <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground">
                        {activeQuestion.level}
                      </span>
                      <span className="rounded-full border border-primary/20 bg-primary/5 px-2 py-1 text-[11px] font-semibold text-primary">
                        {activeQuestion.topic}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Câu {seenQuestionIds.length} / {questionPoolCount} · đã xáo trộn
                      </span>
                    </>
                  ) : (
                    <span className="text-sm font-semibold">
                      {selectedHsk ? `Câu hỏi ${selectedHsk === "ALL" ? "ngẫu nhiên" : selectedHsk}` : "Câu hỏi đang được ẩn"}
                    </span>
                  )}
                  {!activeQuestion && (
                    <span className="text-xs text-muted-foreground">{questionCount} câu trong ngân hàng</span>
                  )}
                </div>
                {activeQuestion && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => hskSelectorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    className="h-8 shrink-0 px-3 text-xs"
                  >
                    Đổi HSK
                  </Button>
                )}
              </CardHeader>
              <CardContent className="flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
                {activeQuestion ? (
                  <>
                    <div className="min-w-0 space-y-2">
                      <p className="break-words font-cn text-[26px] font-bold leading-snug text-foreground sm:text-[30px]">
                        {activeQuestion.hanzi}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {activeQuestion.pinyin && (
                          <p className="text-sm font-semibold text-primary">{activeQuestion.pinyin}</p>
                        )}
                        {activeQuestion.meaning && (
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            aria-expanded={showQuestionHint}
                            aria-controls="practice-question-meaning"
                            onClick={() => setShowQuestionHint((showing) => !showing)}
                            className="h-auto p-0 text-xs text-muted-foreground underline underline-offset-2"
                          >
                            {showQuestionHint ? "Ẩn gợi ý dịch" : "Hiện gợi ý dịch"}
                          </Button>
                        )}
                      </div>
                      {activeQuestion.meaning && (
                        <p
                          id="practice-question-meaning"
                          hidden={!showQuestionHint}
                          className="text-sm text-muted-foreground"
                        >
                          {activeQuestion.meaning}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => playQuestion(activeQuestion)}
                      className="h-11 shrink-0 rounded-xl border-primary/20 bg-primary/5 px-4 text-primary hover:bg-primary/10"
                    >
                      <Volume2 className="mr-2 h-4 w-4" aria-hidden="true" />
                      Nghe câu hỏi
                    </Button>
                  </>
                ) : (
                  <div className="flex min-h-36 w-full flex-col items-center justify-center gap-3 text-center">
                    <LockKeyhole className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                    <p className="font-medium">
                      {selectedHsk && questionPoolCount === 0 ? "Chưa có câu hỏi ở cấp độ này" : "Câu hỏi đang được ẩn"}
                    </p>
                    <p className="max-w-sm text-sm text-muted-foreground">
                      {selectedHsk && questionPoolCount === 0
                        ? "Thêm câu hỏi đúng cấp HSK vào ngân hàng để luyện tập."
                        : "Chọn cấp độ HSK phía trên rồi nhấn “Lấy câu hỏi” để bắt đầu."}
                    </p>
                    {selectedHsk && questionPoolCount === 0 && (
                      <Button type="button" variant="outline" onClick={openQuestionBank}>
                        <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                        Thêm câu hỏi
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="answer-section-title">
            <Card className="rounded-2xl">
              <CardContent className="space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 id="answer-section-title" className="text-[15px] font-bold text-foreground">
                      Câu trả lời của bạn
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {!activeQuestion
                        ? "Chọn cấp độ HSK và lấy câu hỏi trước khi trả lời."
                        : `${answerMode === "voice" ? "Tối đa 90 giây" : "Tối đa 3.000 ký tự"} · Lượt chấm đặt lại lúc 00:00 giờ Việt Nam`}
                    </p>
                  </div>
                  <div
                    role="group"
                    aria-label="Chọn cách trả lời"
                    className="inline-flex rounded-xl border bg-muted/70 p-1"
                  >
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-pressed={answerMode === "voice"}
                      disabled={recording || processingRecording || gradeFetcher.state !== "idle"}
                      onClick={() => {
                        setAnswerMode("voice");
                        setGradeResult(null);
                        setGradeError(null);
                      }}
                      className={`h-8 rounded-lg px-3.5 text-xs ${
                        answerMode === "voice"
                          ? "bg-background text-primary shadow-sm hover:bg-background"
                          : "text-muted-foreground"
                      }`}
                    >
                      <Mic className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Giọng nói
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-pressed={answerMode === "text"}
                      disabled={recording || processingRecording || gradeFetcher.state !== "idle"}
                      onClick={() => {
                        setAnswerMode("text");
                        setGradeResult(null);
                        setGradeError(null);
                      }}
                      className={`h-8 rounded-lg px-3.5 text-xs ${
                        answerMode === "text"
                          ? "bg-background text-primary shadow-sm hover:bg-background"
                          : "text-muted-foreground"
                      }`}
                    >
                      Văn bản
                    </Button>
                  </div>
                </div>

                {answerMode === "voice" ? (
                  <div className="flex flex-col items-center space-y-3 rounded-xl border bg-muted/30 p-5 text-center">
                    <div className="relative">
                      {recording && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 animate-ping rounded-full bg-destructive/30 motion-reduce:animate-none"
                        />
                      )}
                      <Button
                        type="button"
                        variant={recording ? "destructive" : "default"}
                        size="icon"
                        aria-label={recording ? "Dừng ghi âm" : voiceBlob ? "Ghi âm lại" : "Bắt đầu ghi âm"}
                        onClick={recording ? stopRecording : startRecording}
                        disabled={!activeQuestion || processingRecording || gradeFetcher.state !== "idle" || (!recording && !recordingSupported)}
                        className="relative z-10 h-16 w-16 rounded-full p-0 text-xl"
                      >
                        {recording
                          ? <Square className="h-5 w-5" aria-hidden="true" />
                          : processingRecording
                            ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                            : <Mic className="h-6 w-6" aria-hidden="true" />}
                      </Button>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-foreground">
                        {recording
                          ? `Đang ghi âm · ${Math.floor(recordingSeconds / 60)}:${String(recordingSeconds % 60).padStart(2, "0")} / 1:30`
                          : processingRecording
                            ? "Đang xử lý bản ghi trên thiết bị"
                            : !activeQuestion
                              ? "Câu trả lời sẽ mở sau khi lấy câu hỏi"
                            : voiceBlob
                              ? "Đã ghi âm xong câu trả lời"
                              : "Bấm micro để bắt đầu nói tiếng Trung"}
                      </p>
                      <p className="text-xs text-muted-foreground" aria-live="polite">
                        {recording
                          ? "Hãy nói rõ ràng bằng tiếng Trung, bấm nút vuông để dừng."
                          : !activeQuestion
                            ? "Chọn cấp HSK và lấy câu hỏi ở phía trên."
                          : voiceBlob
                            ? "Nghe lại hoặc ghi lại trước khi gửi chấm."
                            : "Tối đa 90 giây · Bạn có thể nghe lại trước khi chấm."}
                      </p>
                    </div>
                    {!recordingSupported && (
                      <p role="status" className="text-sm text-muted-foreground">
                        Trình duyệt chưa hỗ trợ ghi âm tại đây. Hãy chọn chế độ văn bản.
                      </p>
                    )}
                    {voiceUrl && (
                      <div className="flex w-full max-w-md flex-col items-center justify-center gap-2 pt-2 sm:flex-row">
                        <audio controls src={voiceUrl} aria-label="Nghe lại câu trả lời" className="min-w-0 w-full flex-1" />
                        <Button type="button" variant="outline" size="sm" onClick={releaseVoiceRecording}>
                          <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          Ghi lại
                        </Button>
                      </div>
                    )}
                    <label className="flex max-w-2xl items-start gap-2.5 text-left">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                        checked={voiceConsent}
                        onChange={(event) => setVoiceConsent(event.currentTarget.checked)}
                        disabled={!voiceBlob || gradeFetcher.state !== "idle"}
                        aria-describedby="voice-consent-details"
                      />
                      <span className="text-xs leading-snug text-muted-foreground">
                        Đồng ý gửi bản ghi âm đến Google Gemini để chấm điểm.
                        <span id="voice-consent-details" className="mt-0.5 block">
                          Ứng dụng không lưu bản ghi.
                        </span>
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <label htmlFor="chinese-answer" className="text-sm font-medium">
                        Câu trả lời bằng tiếng Trung
                      </label>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground" aria-live="polite">
                        {Array.from(answer.trim()).length} ký tự
                      </span>
                    </div>
                    <Textarea
                      ref={answerRef}
                      id="chinese-answer"
                      value={answer}
                      onChange={(event) => {
                        setAnswer(event.currentTarget.value);
                        setGradeResult(null);
                        setGradeError(null);
                      }}
                      rows={4}
                      maxLength={3000}
                      placeholder="Nhập câu trả lời bằng tiếng Trung..."
                      disabled={!activeQuestion}
                      className="resize-y rounded-xl bg-muted/30 p-3.5 font-cn text-base"
                      aria-describedby="ai-grading-status"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      {QUICK_INSERTS.map((snippet) => (
                        <Button
                          key={snippet}
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 px-2.5 font-cn"
                          onClick={() => insertText(snippet)}
                          disabled={!activeQuestion}
                        >
                          {snippet}
                        </Button>
                      ))}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="ml-auto"
                        onClick={() => {
                          setAnswer("");
                          setGradeResult(null);
                          setGradeError(null);
                        }}
                        disabled={!answer}
                      >
                        Xóa nội dung
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Chỉ chấm ngữ pháp, từ vựng và nội dung (tối đa 55 điểm). Không suy đoán phát âm hay độ lưu loát từ văn bản.
                    </p>
                  </div>
                )}

                <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p id="ai-grading-status" className="text-sm text-muted-foreground" aria-live="polite">
                    {gradeError
                      ? <span role="alert" className="text-destructive">{gradeError}</span>
                      : "Kết quả là đánh giá mô phỏng HSKK, không phải điểm thi chính thức."}
                  </p>
                  <Button
                    type="button"
                    onClick={submitGrade}
                    disabled={!activeQuestion || remainingUses === 0 || gradeFetcher.state !== "idle" || recording || processingRecording}
                    className="h-10 shrink-0 rounded-xl px-5"
                  >
                    {gradeFetcher.state !== "idle"
                      ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />Đang chấm...</>
                      : remainingUses === 0
                        ? "Hết lượt hôm nay"
                        : <><Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />Chấm câu trả lời</>}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="ai-feedback-title">
            <Card className="rounded-2xl">
              <CardHeader className="flex-row items-center justify-between gap-3 px-5 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 id="ai-feedback-title" className="text-[15px] font-bold text-foreground">
                      Phản hồi từ Gemini AI
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      Điểm mô phỏng HSKK và góp ý theo từng tiêu chí
                    </p>
                  </div>
                </div>
                <span
                  aria-live="polite"
                  className="shrink-0 rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground"
                >
                  {gradeFetcher.state !== "idle" ? "Đang chấm" : gradeResult?.status === "graded" ? "Đã chấm" : gradeResult?.status === "ungradable" ? "Chưa đủ dữ liệu" : "Chưa có kết quả"}
                </span>
              </CardHeader>
              <CardContent className="space-y-5 px-5 pb-5 pt-0 sm:px-6 sm:pb-6">
                {gradeResult?.status === "ungradable" ? (
                  <div role="status" className="space-y-2 rounded-xl border bg-muted/30 p-4">
                    <p className="font-medium">Chưa đủ dữ liệu để chấm</p>
                    <p className="text-sm text-muted-foreground">
                      {gradeResult.ungradableReason || "Câu trả lời chưa đủ rõ để đánh giá."}
                    </p>
                  </div>
                ) : gradeResult?.status === "graded" ? (
                  <>
                    <div className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <p className="text-sm text-muted-foreground">
                          {gradeResult.mode === "voice" ? "Tổng điểm mô phỏng HSKK" : "Điểm đánh giá văn bản"}
                        </p>
                        <p className="mt-1 text-3xl font-semibold tabular-nums">
                          {gradeResult.totalScore}
                          <span className="text-lg font-normal text-muted-foreground"> / {gradeResult.totalMaxScore}</span>
                        </p>
                      </div>
                      <p className="max-w-md text-sm text-muted-foreground">{gradeResult.overallFeedback}</p>
                    </div>
                    {gradeResult.transcript && (
                      <div className="space-y-1">
                        <h3 className="text-sm font-medium">
                          {gradeResult.mode === "voice" ? "AI nghe được" : "Câu trả lời đã chấm"}
                        </h3>
                        <p className="rounded-xl bg-muted/30 p-3 font-cn text-base">{gradeResult.transcript}</p>
                      </div>
                    )}
                    <div className="space-y-4">
                      {gradeResult.pronunciation && (
                        <CriterionScore label="Phát âm, thanh điệu, ngữ điệu" result={gradeResult.pronunciation} />
                      )}
                      {gradeResult.fluency && (
                        <CriterionScore label="Độ lưu loát" result={gradeResult.fluency} />
                      )}
                      {gradeResult.grammar && (
                        <CriterionScore label="Ngữ pháp" result={gradeResult.grammar} />
                      )}
                      {gradeResult.vocabulary && (
                        <CriterionScore label="Từ vựng" result={gradeResult.vocabulary} />
                      )}
                      {gradeResult.content && (
                        <CriterionScore label="Nội dung và hoàn thành yêu cầu" result={gradeResult.content} />
                      )}
                    </div>
                    <p className="border-t pt-4 text-xs text-muted-foreground">
                      Đây là điểm đánh giá mô phỏng HSKK, không phải kết quả thi chính thức.
                    </p>
                  </>
                ) : (
                  <div className="rounded-xl border border-dashed bg-muted/20 px-4 py-5 text-center">
                    <p className="text-sm text-muted-foreground">
                      {gradeFetcher.state !== "idle"
                        ? "Đang phân tích câu trả lời theo các tiêu chí chấm."
                        : <>Hoàn thành câu trả lời phía trên và bấm <strong className="text-foreground">Chấm câu trả lời</strong> để xem nhận xét chi tiết.</>}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        </div>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="question-bank-title"
        onClose={() => setQuestionBankOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setQuestionBankOpen(false);
        }}
        className="m-auto max-h-[88dvh] w-[calc(100%-2rem)] max-w-2xl rounded-lg border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <div className="flex max-h-[88dvh] flex-col">
          <header className="flex items-start justify-between gap-4 border-b p-5">
            <div>
              <h2 id="question-bank-title" className="text-lg font-semibold">Ngân hàng câu hỏi</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Câu hỏi mẫu được dùng chung; câu hỏi bạn thêm được lưu cho tài khoản của bạn.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Đóng ngân hàng câu hỏi"
              onClick={() => setQuestionBankOpen(false)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </header>

          <div className="space-y-5 overflow-y-auto p-5">
            <createFetcher.Form
              method="post"
              ref={questionFormRef}
              className="space-y-3 rounded-md bg-muted/40 p-4"
            >
              <input type="hidden" name="intent" value="create" />
              <h3 className="text-sm font-medium">Thêm câu hỏi vào ngân hàng của bạn</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  name="hanzi"
                  autoComplete="off"
                  autoFocus
                  placeholder="Câu hỏi tiếng Trung"
                  aria-label="Câu hỏi tiếng Trung mới"
                  maxLength={300}
                  required
                />
                <Input
                  name="meaning"
                  placeholder="Nghĩa tiếng Việt"
                  aria-label="Nghĩa tiếng Việt"
                  maxLength={500}
                  required
                />
              </div>
              <label className="block space-y-1.5 text-sm font-medium">
                Cấp độ HSK
                <select
                  name="level"
                  defaultValue="HSK 1"
                  required
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {HSK_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  name="pinyin"
                  placeholder="Pinyin (không bắt buộc)"
                  aria-label="Pinyin câu hỏi"
                  maxLength={200}
                />
                <Input
                  name="topic"
                  placeholder="Chủ đề (không bắt buộc)"
                  aria-label="Chủ đề câu hỏi"
                  maxLength={100}
                />
                <Button type="submit" className="shrink-0" disabled={createFetcher.state !== "idle"}>
                  <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                  {createFetcher.state !== "idle" ? "Đang lưu..." : "Lưu câu hỏi"}
                </Button>
              </div>
              {createFetcher.data?.intent === "create" && !createFetcher.data.success && (
                <p role="alert" className="text-sm text-destructive">{createFetcher.data.error}</p>
              )}
            </createFetcher.Form>

            <section aria-label="Danh sách câu hỏi hiện tại" className="space-y-2">
              <h3 className="text-sm font-medium">Câu hỏi đã lưu ({questionCount})</h3>
              {bankFetcher.state !== "idle" && questions.length === 0 && (
                <p role="status" className="text-sm text-muted-foreground">Đang tải câu hỏi...</p>
              )}
              {bankFetcher.state === "idle" && questions.length === 0 && (
                <p className="text-sm text-muted-foreground">Chưa có câu hỏi nào được lưu.</p>
              )}
              {questions.map((question) => (
                <div key={question.id} className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">
                    {question.level} · {question.topic}
                  </p>
                  <p className="mt-1 font-cn font-medium">{question.hanzi}</p>
                  {question.pinyin && (
                    <p className="mt-1 text-sm text-primary">{question.pinyin}</p>
                  )}
                  <p className="mt-1 text-sm text-muted-foreground">{question.meaning}</p>
                </div>
              ))}
            </section>
          </div>
        </div>
      </dialog>
    </AppShell>
  );
}
