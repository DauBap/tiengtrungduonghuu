import { useCallback, useEffect, useRef, useState } from "react";
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useLoaderData, useFetcher, Link } from "react-router";
import { requireRole } from "~/lib/session.server";
import {
  getLessonForAdmin,
  getPhoneticsConfig,
  migrateLegacyPhoneticsToDatabase,
} from "~/lib/db.server";
import { prisma } from "~/lib/prisma.server";
import { saveUploadedAsset } from "~/lib/storage.server";
import {
  parseFlashcardConfig,
  parseListeningConfig,
  parsePhoneticsConfig,
} from "~/lib/learning-blocks";
import {
  WORD_TYPES,
  WORD_TYPE_META,
  parseWordTypes,
  type WordType,
} from "~/lib/word-types";
import { AppShell } from "~/components/layout/app-shell";
import { HskPracticeEditor } from "~/components/admin/hsk-practice-editor";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Textarea } from "~/components/ui/textarea";
import { Label } from "~/components/ui/label";
import { Badge } from "~/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Overlay } from "~/components/common/overlay";
import { useModalScrollLock } from "~/components/common/use-modal-scroll-lock";
import {
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  ChevronUp,
  ChevronDown,
  Volume2,
  BookOpen,
  Layers,
  Headphones,
  GraduationCap,
  ClipboardCheck,
  Eye,
  Settings,
  BookMarked,
  AudioLines,
  Maximize2,
  Minimize2,
  Languages,
} from "lucide-react";
import { speakChinese } from "~/lib/speech";
import { parseAnswerVariants } from "~/lib/listening-answer";
import {
  getHskPracticeIndex,
  hskPracticeAdminLessonSchema,
  hskPracticePinyinSchema,
} from "~/lib/hsk-practice";
import {
  getHskPracticeAdminData,
  HskPracticeAdminValidationError,
  saveHskPracticeAdminLesson,
} from "~/lib/hsk-practice.server";

type VocabRow = {
  id: string;
  chinese: string;
  chineseAlternatives: string[];
  pinyin: string;
  pinyinAlternatives: string[];
  translation: string;
  translationAlternatives: string[];
  wordTypes: WordType[];
  audioUrl: string | null;
  note: string | null;
  order: number;
};
type SentenceRow = {
  id: string;
  chinese: string;
  chineseAlternatives: string[];
  pinyin: string;
  pinyinAlternatives: string[];
  translation: string;
  audioUrl: string | null;
  note: string | null;
  order: number;
};
/** Ba chế độ modal dùng chung cho cả từ vựng và câu */
type VocabModalMode = "create" | "edit" | "delete" | null;
type LessonSettingsTab =
  | "vocabulary"
  | "flashcard"
  | "listening"
  | "lesson"
  | "phonetics"
  | "grammar"
  | "translation"
  | "workbook"
  | "review"
  | "hskPractice";

const LESSON_SETTINGS_TABS = [
  { id: "vocabulary", label: "Từ vựng", icon: BookOpen },
  { id: "flashcard", label: "Flashcard", icon: Layers },
  { id: "lesson", label: "Bài khóa", icon: BookOpen },
  { id: "listening", label: "Nghe câu", icon: Headphones },
  { id: "grammar", label: "Ngữ pháp", icon: GraduationCap },
  { id: "translation", label: "Luyện dịch", icon: Languages },
  { id: "workbook", label: "Sách bài tập", icon: BookMarked },
  { id: "review", label: "Ôn từ vựng", icon: ClipboardCheck },
  { id: "phonetics", label: "Ngữ âm", icon: AudioLines },
  { id: "hskPractice", label: "Luyện tập HSK", icon: ClipboardCheck },
] as const;

export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireRole(request, ["admin"]);
  const lesson = await getLessonForAdmin(params.lessonId!);
  if (!lesson) throw new Response("Không tìm thấy bài học", { status: 404 });
  const previousLessons = await prisma.lesson.count({
    where: { courseId: lesson.courseId, order: { lt: lesson.order } },
  });
  const hskPracticeIndex = getHskPracticeIndex(lesson.course.code, previousLessons + 1);
  const hskPractice = hskPracticeIndex === null
    ? null
    : await getHskPracticeAdminData(lesson.course.code, hskPracticeIndex);
  await migrateLegacyPhoneticsToDatabase(lesson.id);
  const phoneticsSections = await prisma.phoneticsSection.findMany({
    where: { lessonId: lesson.id },
    orderBy: { order: "asc" },
    include: { questions: { orderBy: { order: "asc" } } },
  });
  return { user, lesson, lessonNumber: previousLessons + 1, phoneticsSections, hskPractice };
}

function isHttpOrLocalPath(value: string) {
  return /^https?:\/\/.+/i.test(value) || (value.startsWith("/") && !value.startsWith("//"));
}

export async function action({ request, params }: ActionFunctionArgs) {
  await requireRole(request, ["admin"]);
  const lessonId = params.lessonId!;
  const form = await request.formData();
  const intent = String(form.get("intent"));

  if (intent === "hsk-practice-save") {
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, courseId: true, order: true, course: { select: { code: true } } },
    });
    if (!lesson) throw new Response("Không tìm thấy bài học", { status: 404 });
    const previousLessons = await prisma.lesson.count({
      where: { courseId: lesson.courseId, order: { lt: lesson.order } },
    });
    const lessonIndex = getHskPracticeIndex(lesson.course.code, previousLessons + 1);
    if (lessonIndex === null) {
      throw new Response("Bài học này không có nội dung luyện tập HSK.", { status: 404 });
    }

    let lessonData: unknown;
    let pinyinData: unknown;
    try {
      lessonData = JSON.parse(String(form.get("lessonData") ?? ""));
      pinyinData = JSON.parse(String(form.get("pinyinData") ?? ""));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return { hskPracticeError: "Dữ liệu gửi lên không hợp lệ. Vui lòng tải lại trang và thử lại." };
    }

    const parsedLesson = hskPracticeAdminLessonSchema.safeParse(lessonData);
    if (!parsedLesson.success) {
      return { hskPracticeError: "Nội dung bài luyện tập chưa đúng định dạng." };
    }
    const parsedPinyin = hskPracticePinyinSchema.safeParse(pinyinData);
    if (!parsedPinyin.success) {
      return { hskPracticeError: "Dữ liệu pinyin chưa đúng định dạng." };
    }
    try {
      await saveHskPracticeAdminLesson(lesson.course.code, lessonIndex, parsedLesson.data, parsedPinyin.data);
    } catch (error) {
      if (!(error instanceof HskPracticeAdminValidationError)) throw error;
      return { hskPracticeError: error.message };
    }
    return { hskPracticeSaved: true };
  }

  if (intent.startsWith("phonetics-")) {
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { id: true },
    });
    if (!lesson) throw new Response("Không tìm thấy bài học", { status: 404 });

    await migrateLegacyPhoneticsToDatabase(lessonId);

    if (
      intent === "phonetics-section-create" ||
      intent === "phonetics-section-edit"
    ) {
      const title = String(form.get("title") ?? "").trim();
      const description = String(form.get("description") ?? "").trim();
      const audioValue = String(form.get("audio") ?? "").trim();
      if (!title)
        return { phoneticsError: "Tên phần Ngữ âm không được để trống." };
      if (audioValue && !isHttpOrLocalPath(audioValue)) {
        return { phoneticsError: "Audio phải là URL http(s), đường dẫn trong site hoặc để trống." };
      }

      if (intent === "phonetics-section-create") {
        const lastSection = await prisma.phoneticsSection.findFirst({
          where: { lessonId },
          orderBy: { sectionKey: "desc" },
          select: { sectionKey: true, order: true },
        });
        await prisma.phoneticsSection.create({
          data: {
            lessonId,
            sectionKey: (lastSection?.sectionKey ?? 0) + 1,
            title,
            description,
            audio: audioValue || null,
            order: (lastSection?.order ?? -1) + 1,
          },
        });
      } else {
        const sectionId = String(form.get("sectionId") ?? "");
        const updated = await prisma.phoneticsSection.updateMany({
          where: { id: sectionId, lessonId },
          data: {
            title,
            description,
            audio: audioValue || null,
          },
        });
        if (updated.count === 0)
          throw new Response("Không tìm thấy phần Ngữ âm", { status: 404 });
      }
      return { phoneticsSaved: true };
    }

    if (intent === "phonetics-section-delete") {
      const sectionId = String(form.get("sectionId") ?? "");
      const deleted = await prisma.phoneticsSection.deleteMany({
        where: { id: sectionId, lessonId },
      });
      if (deleted.count === 0)
        throw new Response("Không tìm thấy phần Ngữ âm", { status: 404 });
      return { phoneticsSaved: true };
    }

    if (
      intent === "phonetics-question-create" ||
      intent === "phonetics-question-edit"
    ) {
      const sectionId = String(form.get("sectionId") ?? "");
      const section = await prisma.phoneticsSection.findFirst({
        where: { id: sectionId, lessonId },
        select: { id: true },
      });
      if (!section)
        throw new Response("Không tìm thấy phần Ngữ âm", { status: 404 });

      const type = String(form.get("type") ?? "");
      const full = String(form.get("full") ?? "").trim();
      const audioText = String(form.get("audioText") ?? "").trim();
      const given = String(form.get("given") ?? "").trim();
      const answer = String(form.get("answer") ?? "").trim();
      const syllable = String(form.get("syllable") ?? "").trim();
      const answerTone = Number(form.get("answerTone"));
      const item =
        type === "tone"
          ? {
              id: 1,
              type: "tone" as const,
              syllable,
              answerTone,
              full,
              audioText,
            }
          : type === "initial" || type === "final"
            ? { id: 1, type, given, answer, full, audioText }
            : null;
      if (!item) return { phoneticsError: "Dạng câu hỏi Ngữ âm không hợp lệ." };
      const parsed = parsePhoneticsConfig({
        sections: [
          {
            id: 1,
            title: "Kiểm tra",
            description: "",
            audio: null,
            items: [item],
          },
        ],
      });
      if (!parsed.ok)
        return { phoneticsError: `Câu hỏi chưa hợp lệ: ${parsed.error}` };

      const data =
        item.type === "tone"
          ? {
              type: "TONE" as const,
              given: null,
              answer: null,
              syllable: item.syllable,
              answerTone: item.answerTone,
              full: item.full,
              audioText: item.audioText,
            }
          : {
              type:
                item.type === "initial"
                  ? ("INITIAL" as const)
                  : ("FINAL" as const),
              given: item.given,
              answer: item.answer,
              syllable: null,
              answerTone: null,
              full: item.full,
              audioText: item.audioText,
            };

      if (intent === "phonetics-question-create") {
        const lastQuestion = await prisma.phoneticsQuestion.findFirst({
          where: { sectionId },
          orderBy: { questionKey: "desc" },
          select: { questionKey: true, order: true },
        });
        await prisma.phoneticsQuestion.create({
          data: {
            sectionId,
            questionKey: (lastQuestion?.questionKey ?? 0) + 1,
            order: (lastQuestion?.order ?? -1) + 1,
            ...data,
          },
        });
      } else {
        const questionId = String(form.get("questionId") ?? "");
        const updated = await prisma.phoneticsQuestion.updateMany({
          where: { id: questionId, sectionId },
          data,
        });
        if (updated.count === 0)
          throw new Response("Không tìm thấy câu hỏi Ngữ âm", { status: 404 });
      }
      return { phoneticsSaved: true };
    }

    if (intent === "phonetics-question-delete") {
      const questionId = String(form.get("questionId") ?? "");
      const sectionId = String(form.get("sectionId") ?? "");
      const deleted = await prisma.phoneticsQuestion.deleteMany({
        where: {
          id: questionId,
          sectionId: { equals: sectionId },
          section: { lessonId },
        },
      });
      if (deleted.count === 0)
        throw new Response("Không tìm thấy câu hỏi Ngữ âm", { status: 404 });
      return { phoneticsSaved: true };
    }

    return { phoneticsError: "Thao tác Ngữ âm không hợp lệ." };
  }

  // ── Bài khóa (audio script) ──
  if (intent === "lesson-script-create" || intent === "lesson-script-edit") {
    const title = String(form.get("title") ?? "").trim();
    const audioUrl = String(form.get("audioUrl") ?? "").trim();
    const uploadedFile = form.get("audioFile");
    const uploadedAudioFile =
      uploadedFile instanceof File && uploadedFile.name ? uploadedFile : null;
    const showScript =
      form.get("showScript") === "on" || form.get("showScript") === "true";
    const scriptId = String(form.get("lessonAudioScriptId") ?? "");

    if (!title)
      return { error: "Vui lòng nhập tiêu đề bài khóa", field: "title" };
    if (
      uploadedAudioFile &&
      (!uploadedAudioFile.type.startsWith("audio/") || uploadedAudioFile.size === 0)
    ) {
      return {
        error: "Vui lòng chọn file audio hợp lệ",
        field: "audioUrl",
      };
    }
    if (!uploadedAudioFile && audioUrl && !isHttpOrLocalPath(audioUrl)) {
      return {
        error: "Link audio phải là URL http(s) hoặc đường dẫn trong site",
        field: "audioUrl",
      };
    }

    const names = form.getAll("speakerName").map((v) => String(v ?? "").trim());
    const chineses = form
      .getAll("speakerChinese")
      .map((v) => String(v ?? "").trim());
    const pinyins = form
      .getAll("speakerPinyin")
      .map((v) => String(v ?? "").trim());
    const translations = form
      .getAll("speakerTranslation")
      .map((v) => String(v ?? "").trim());
    const speakers = names.map((name, i) => ({
      speakerName: name || `Người ${i + 1}`,
      chinese: chineses[i] ?? "",
      pinyin: pinyins[i] ?? "",
      translation: translations[i] ?? "",
      order: i,
    }));

    if (
      speakers.length === 0 ||
      speakers.some((s) => !s.chinese || !s.pinyin || !s.translation)
    ) {
      return {
        error:
          "Vui lòng nhập đầy đủ từng dòng người nói: chữ Hán, pinyin và nghĩa tiếng Việt.",
        field: "speaker",
      };
    }

    const uploadedAudioUrl = await saveUploadedAsset(uploadedAudioFile, {
      kind: "lesson-audio",
      lessonId,
    });

    if (intent === "lesson-script-edit") {
      await prisma.lessonAudioScript.update({
        where: { id: scriptId },
        data: {
          title,
          audioUrl: uploadedAudioUrl || audioUrl || null,
          showScript,
          speakers: {
            deleteMany: {},
            create: speakers.map((s) => ({
              speakerName: s.speakerName,
              chinese: s.chinese,
              pinyin: s.pinyin,
              translation: s.translation,
              order: s.order,
            })),
          },
        },
      });
    } else {
      const last = await prisma.lessonAudioScript.findFirst({
        where: { lessonId },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      await prisma.lessonAudioScript.create({
        data: {
          lessonId,
          title,
          audioUrl: uploadedAudioUrl || audioUrl || null,
          showScript,
          order: (last?.order ?? 0) + 1,
          speakers: {
            create: speakers.map((s) => ({
              speakerName: s.speakerName,
              chinese: s.chinese,
              pinyin: s.pinyin,
              translation: s.translation,
              order: s.order,
            })),
          },
        },
      });
    }
    return { success: true };
  }

  if (intent === "lesson-script-delete") {
    const scriptId = String(form.get("lessonAudioScriptId") ?? "");
    await prisma.lessonAudioScript.delete({ where: { id: scriptId } });
    return { success: true };
  }

  // ── Từ vựng ──
  if (intent === "vocab-create" || intent === "vocab-edit") {
    const chinese = String(form.get("chinese") ?? "").trim();
    const chineseAlternatives = parseAnswerVariants(
      String(form.get("chineseAlternatives") ?? ""),
      chinese,
    );
    const pinyin = String(form.get("pinyin") ?? "").trim();
    const pinyinAlternatives = parseAnswerVariants(
      String(form.get("pinyinAlternatives") ?? ""),
      pinyin,
    );
    const translation = String(form.get("translation") ?? "").trim();
    const translationAlternatives = parseAnswerVariants(
      String(form.get("translationAlternatives") ?? ""),
      translation,
    );
    const audioUrl = String(form.get("audioUrl") ?? "").trim();
    const note = String(form.get("note") ?? "").trim();
    const wordTypes = parseWordTypes(form.getAll("wordTypes"));

    if (!chinese) return { error: "Vui lòng nhập chữ Hán", field: "chinese" };
    if (!pinyin) return { error: "Vui lòng nhập pinyin", field: "pinyin" };
    if (!translation)
      return { error: "Vui lòng nhập nghĩa tiếng Việt", field: "translation" };
    if (audioUrl && !isHttpOrLocalPath(audioUrl)) {
      return {
        error: "Link audio phải là URL http(s) hoặc đường dẫn trong site",
        field: "audioUrl",
      };
    }

    const data = {
      chinese,
      chineseAlternatives,
      pinyin,
      pinyinAlternatives,
      translation,
      translationAlternatives,
      wordTypes,
      audioUrl: audioUrl || null,
      note: note || null,
    };

    if (intent === "vocab-edit") {
      await prisma.vocabItem.update({
        where: { id: String(form.get("vocabId")) },
        data,
      });
    } else {
      const last = await prisma.vocabItem.findFirst({
        where: { lessonId },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      await prisma.vocabItem.create({
        data: { ...data, lessonId, order: (last?.order ?? 0) + 1 },
      });
    }
    return { success: true };
  }

  if (intent === "vocab-delete") {
    const vocabId = String(form.get("vocabId"));
    // Bỏ từ này khỏi mọi block đang tham chiếu tới nó, tránh block trỏ vào từ đã xóa
    const blocks = await prisma.learningBlock.findMany({
      where: { lessonId },
      select: { id: true, config: true },
    });
    for (const block of blocks) {
      const config = block.config as { vocabItemIds?: unknown };
      if (!Array.isArray(config?.vocabItemIds)) continue;
      const ids = config.vocabItemIds as string[];
      if (!ids.includes(vocabId)) continue;
      await prisma.learningBlock.update({
        where: { id: block.id },
        data: {
          config: {
            ...(block.config as object),
            vocabItemIds: ids.filter((id) => id !== vocabId),
          },
        },
      });
    }
    await prisma.vocabItem.delete({ where: { id: vocabId } });
    return { success: true };
  }

  if (intent === "vocab-move") {
    const vocabId = String(form.get("vocabId"));
    const direction = String(form.get("direction"));
    const current = await prisma.vocabItem.findUnique({
      where: { id: vocabId },
      select: { id: true, order: true },
    });
    if (!current) return { error: "Không tìm thấy từ vựng" };
    const neighbour = await prisma.vocabItem.findFirst({
      where: {
        lessonId,
        order:
          direction === "up" ? { lt: current.order } : { gt: current.order },
      },
      orderBy: { order: direction === "up" ? "desc" : "asc" },
      select: { id: true, order: true },
    });
    if (!neighbour) return { success: true };
    await prisma.$transaction([
      prisma.vocabItem.update({
        where: { id: current.id },
        data: { order: -1 },
      }),
      prisma.vocabItem.update({
        where: { id: neighbour.id },
        data: { order: current.order },
      }),
      prisma.vocabItem.update({
        where: { id: current.id },
        data: { order: neighbour.order },
      }),
    ]);
    return { success: true };
  }

  // ── Câu mẫu (nguồn cho block Nghe câu) ──
  if (intent === "sentence-create" || intent === "sentence-edit") {
    const chinese = String(form.get("chinese") ?? "").trim();
    const chineseAlternatives = parseAnswerVariants(
      String(form.get("chineseAlternatives") ?? ""),
      chinese,
    );
    const pinyin = String(form.get("pinyin") ?? "").trim();
    const pinyinAlternatives = parseAnswerVariants(
      String(form.get("pinyinAlternatives") ?? ""),
      pinyin,
    );
    const translation = String(form.get("translation") ?? "").trim();
    const audioUrl = String(form.get("audioUrl") ?? "").trim();
    const note = String(form.get("note") ?? "").trim();

    if (!chinese)
      return { error: "Vui lòng nhập câu tiếng Trung", field: "chinese" };
    if (!pinyin) return { error: "Vui lòng nhập pinyin", field: "pinyin" };
    if (!translation)
      return { error: "Vui lòng nhập nghĩa tiếng Việt", field: "translation" };
    if (audioUrl && !isHttpOrLocalPath(audioUrl)) {
      return {
        error: "Link audio phải là URL http(s) hoặc đường dẫn trong site",
        field: "audioUrl",
      };
    }

    const data = {
      chinese,
      chineseAlternatives,
      pinyin,
      pinyinAlternatives,
      translation,
      audioUrl: audioUrl || null,
      note: note || null,
    };

    if (intent === "sentence-edit") {
      await prisma.sentenceItem.update({
        where: { id: String(form.get("sentenceId")) },
        data,
      });
    } else {
      const last = await prisma.sentenceItem.findFirst({
        where: { lessonId },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      await prisma.sentenceItem.create({
        data: { ...data, lessonId, order: (last?.order ?? 0) + 1 },
      });
    }
    return { success: true };
  }

  if (intent === "sentence-delete") {
    const sentenceId = String(form.get("sentenceId"));
    // Bỏ câu này khỏi mọi block đang tham chiếu, tránh block trỏ vào câu đã xóa
    const blocks = await prisma.learningBlock.findMany({
      where: { lessonId },
      select: { id: true, config: true },
    });
    for (const block of blocks) {
      const config = block.config as { sentenceItemIds?: unknown };
      if (!Array.isArray(config?.sentenceItemIds)) continue;
      const ids = config.sentenceItemIds as string[];
      if (!ids.includes(sentenceId)) continue;
      await prisma.learningBlock.update({
        where: { id: block.id },
        data: {
          config: {
            ...(block.config as object),
            sentenceItemIds: ids.filter((id) => id !== sentenceId),
          },
        },
      });
    }
    await prisma.sentenceItem.delete({ where: { id: sentenceId } });
    return { success: true };
  }

  if (intent === "sentence-move") {
    const sentenceId = String(form.get("sentenceId"));
    const direction = String(form.get("direction"));
    const current = await prisma.sentenceItem.findUnique({
      where: { id: sentenceId },
      select: { id: true, order: true },
    });
    if (!current) return { error: "Không tìm thấy câu" };
    const neighbour = await prisma.sentenceItem.findFirst({
      where: {
        lessonId,
        order:
          direction === "up" ? { lt: current.order } : { gt: current.order },
      },
      orderBy: { order: direction === "up" ? "desc" : "asc" },
      select: { id: true, order: true },
    });
    if (!neighbour) return { success: true };
    await prisma.$transaction([
      prisma.sentenceItem.update({
        where: { id: current.id },
        data: { order: -1 },
      }),
      prisma.sentenceItem.update({
        where: { id: neighbour.id },
        data: { order: current.order },
      }),
      prisma.sentenceItem.update({
        where: { id: current.id },
        data: { order: neighbour.order },
      }),
    ]);
    return { success: true };
  }

  return null;
}

// ─── Modal từ vựng ───────────────────────────────────────────────────────────

function VocabModal({
  mode,
  vocab,
  onClose,
}: {
  mode: VocabModalMode;
  vocab: VocabRow | null;
  onClose: () => void;
}) {
  const fetcher = useFetcher<{
    error?: string;
    field?: string;
    success?: boolean;
  }>();
  const isLoading = fetcher.state !== "idle";

  // Đóng modal sau khi action thành công. Phải nằm trong effect, không gọi
  // onClose() giữa lúc render (setState của cha) — và component được mount lại
  // qua `key` mỗi lần mở nên fetcher.data luôn sạch, không dính kết quả lần trước.
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.success) onClose();
  }, [fetcher.state, fetcher.data, onClose]);

  if (!mode) return null;

  if (mode === "delete") {
    return (
      <Overlay onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-bold">Xóa từ vựng</h2>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <p>
              Xóa từ <strong>{vocab?.chinese}</strong> ({vocab?.translation})?
              Từ này cũng sẽ bị loại khỏi các dạng bài học đang dùng nó.
            </p>
          </div>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="vocab-delete" />
            <input type="hidden" name="vocabId" value={vocab?.id} />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isLoading}
              >
                Hủy
              </Button>
              <Button type="submit" variant="destructive" disabled={isLoading}>
                {isLoading && (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                )}
                Xóa từ vựng
              </Button>
            </div>
          </fetcher.Form>
        </div>
      </Overlay>
    );
  }

  const isEdit = mode === "edit";
  return (
    <Overlay onClose={onClose}>
      <fetcher.Form method="post" noValidate className="space-y-4">
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-bold">
            {isEdit ? "Chỉnh sửa từ vựng" : "Thêm từ vựng"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {fetcher.data?.error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}
        <input
          type="hidden"
          name="intent"
          value={isEdit ? "vocab-edit" : "vocab-create"}
        />
        {isEdit && <input type="hidden" name="vocabId" value={vocab?.id} />}
        <div className="space-y-2">
          <Label htmlFor="chinese">
            Chữ Hán <span className="text-destructive">*</span>
          </Label>
          <Input
            id="chinese"
            name="chinese"
            defaultValue={vocab?.chinese}
            placeholder="你好"
            className="text-lg"
            aria-invalid={fetcher.data?.field === "chinese" || undefined}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="chineseAlternatives">
            Chữ Hán khác được chấp nhận{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (mỗi đáp án một dòng)
            </span>
          </Label>
          <Textarea
            id="chineseAlternatives"
            name="chineseAlternatives"
            defaultValue={vocab?.chineseAlternatives.join("\n")}
            rows={2}
            placeholder="Các cách viết khác của từ này"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pinyin">
            Pinyin <span className="text-destructive">*</span>
          </Label>
          <Input
            id="pinyin"
            name="pinyin"
            defaultValue={vocab?.pinyin}
            placeholder="nǐ hǎo"
            className="pinyin-text"
            aria-invalid={fetcher.data?.field === "pinyin" || undefined}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pinyinAlternatives">
            Pinyin khác được chấp nhận{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (mỗi đáp án một dòng)
            </span>
          </Label>
          <Textarea
            id="pinyinAlternatives"
            name="pinyinAlternatives"
            defaultValue={vocab?.pinyinAlternatives.join("\n")}
            rows={2}
            placeholder="Biến thể phiên âm khác"
            className="pinyin-text"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="translation">
            Nghĩa tiếng Việt <span className="text-destructive">*</span>
          </Label>
          <Input
            id="translation"
            name="translation"
            defaultValue={vocab?.translation}
            placeholder="Xin chào"
            aria-invalid={fetcher.data?.field === "translation" || undefined}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="translationAlternatives">
            Nghĩa khác được chấp nhận{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (mỗi đáp án một dòng)
            </span>
          </Label>
          <Textarea
            id="translationAlternatives"
            name="translationAlternatives"
            defaultValue={vocab?.translationAlternatives.join("\n")}
            rows={2}
            placeholder="Các nghĩa tương đương khác"
          />
        </div>
        <div className="space-y-2">
          <Label>
            Từ loại{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (tùy chọn, có thể chọn nhiều)
            </span>
          </Label>
          <div className="grid grid-cols-2 gap-2 rounded-md border border-input bg-background p-2">
            {WORD_TYPES.map((t) => (
              <label
                key={t}
                className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted/50"
              >
                <input
                  type="checkbox"
                  name="wordTypes"
                  value={t}
                  defaultChecked={vocab?.wordTypes?.includes(t) ?? false}
                  className="h-4 w-4"
                />
                <span>
                  {WORD_TYPE_META[t].label} ({WORD_TYPE_META[t].chinese})
                </span>
              </label>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="note">
            Ghi chú{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (tùy chọn)
            </span>
          </Label>
          <Input
            id="note"
            name="note"
            defaultValue={vocab?.note ?? ""}
            placeholder="Dùng trong tình huống thân mật"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="audioUrl">
            Link audio{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (tùy chọn)
            </span>
          </Label>
          <Input
            id="audioUrl"
            name="audioUrl"
            defaultValue={vocab?.audioUrl ?? ""}
            placeholder="https://..."
            aria-invalid={fetcher.data?.field === "audioUrl" || undefined}
          />
          <p className="text-xs text-muted-foreground">
            Để trống thì dùng giọng đọc tự động của trình duyệt.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
          >
            Hủy
          </Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
            {isEdit ? "Lưu thay đổi" : "Thêm từ vựng"}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}

// ─── Modal câu mẫu ───────────────────────────────────────────────────────────

function SentenceModal({
  mode,
  sentence,
  onClose,
}: {
  mode: VocabModalMode;
  sentence: SentenceRow | null;
  onClose: () => void;
}) {
  const fetcher = useFetcher<{
    error?: string;
    field?: string;
    success?: boolean;
  }>();
  const isLoading = fetcher.state !== "idle";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.success) onClose();
  }, [fetcher.state, fetcher.data, onClose]);

  if (!mode) return null;

  if (mode === "delete") {
    return (
      <Overlay onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-bold">Xóa câu</h2>
            <button
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <p>
              Xóa câu <strong>{sentence?.chinese}</strong>? Câu này cũng sẽ bị
              loại khỏi các dạng bài học đang dùng nó.
            </p>
          </div>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="sentence-delete" />
            <input type="hidden" name="sentenceId" value={sentence?.id} />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isLoading}
              >
                Hủy
              </Button>
              <Button type="submit" variant="destructive" disabled={isLoading}>
                {isLoading && (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                )}
                Xóa câu
              </Button>
            </div>
          </fetcher.Form>
        </div>
      </Overlay>
    );
  }

  const isEdit = mode === "edit";
  return (
    <Overlay onClose={onClose}>
      <fetcher.Form method="post" noValidate className="space-y-4">
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-bold">
            {isEdit ? "Chỉnh sửa câu" : "Thêm câu"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {fetcher.data?.error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}
        <input
          type="hidden"
          name="intent"
          value={isEdit ? "sentence-edit" : "sentence-create"}
        />
        {isEdit && (
          <input type="hidden" name="sentenceId" value={sentence?.id} />
        )}
        <div className="space-y-2">
          <Label htmlFor="s-chinese">
            Câu tiếng Trung <span className="text-destructive">*</span>
          </Label>
          <ExpandableTextField
            id="s-chinese"
            name="chinese"
            defaultValue={sentence?.chinese}
            placeholder="你好，我叫小明。"
            className="text-lg"
            ariaInvalid={fetcher.data?.field === "chinese"}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-chineseAlternatives">
            Câu tiếng Trung khác được chấp nhận{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (mỗi đáp án một dòng)
            </span>
          </Label>
          <ExpandableTextField
            id="s-chineseAlternatives"
            name="chineseAlternatives"
            defaultValue={sentence?.chineseAlternatives.join("\n")}
            rows={2}
            placeholder="Cách diễn đạt khác có cùng nghĩa"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-pinyin">
            Pinyin <span className="text-destructive">*</span>
          </Label>
          <ExpandableTextField
            id="s-pinyin"
            name="pinyin"
            defaultValue={sentence?.pinyin}
            placeholder="nǐ hǎo, wǒ jiào xiǎo míng."
            className="pinyin-text"
            ariaInvalid={fetcher.data?.field === "pinyin"}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-pinyinAlternatives">
            Pinyin khác được chấp nhận{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (mỗi đáp án một dòng)
            </span>
          </Label>
          <ExpandableTextField
            id="s-pinyinAlternatives"
            name="pinyinAlternatives"
            defaultValue={sentence?.pinyinAlternatives.join("\n")}
            rows={2}
            placeholder="Biến thể phiên âm khác"
            className="pinyin-text"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-translation">
            Nghĩa tiếng Việt <span className="text-destructive">*</span>
          </Label>
          <ExpandableTextField
            id="s-translation"
            name="translation"
            defaultValue={sentence?.translation}
            placeholder="Xin chào, tôi tên là Tiểu Minh."
            ariaInvalid={fetcher.data?.field === "translation"}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-note">
            Ghi chú{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (tùy chọn)
            </span>
          </Label>
          <ExpandableTextField
            id="s-note"
            name="note"
            defaultValue={sentence?.note ?? ""}
            placeholder="Câu giới thiệu bản thân"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="s-audioUrl">
            Link audio{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (tùy chọn)
            </span>
          </Label>
          <ExpandableTextField
            id="s-audioUrl"
            name="audioUrl"
            defaultValue={sentence?.audioUrl ?? ""}
            placeholder="https://..."
            ariaInvalid={fetcher.data?.field === "audioUrl"}
          />
          <p className="text-xs text-muted-foreground">
            Để trống thì dùng giọng đọc tự động của trình duyệt.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
          >
            Hủy
          </Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
            {isEdit ? "Lưu thay đổi" : "Thêm câu"}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}

// ─── Preview cấu hình block ──────────────────────────────────────────────────

function FlashcardBlockPreview({
  block,
  vocabCount,
}: {
  block: { config: unknown };
  vocabCount: number;
}) {
  const parsed = parseFlashcardConfig(block.config);
  if (!parsed.ok) {
    return (
      <p className="text-sm text-warning">
        Cấu hình không hợp lệ ({parsed.error}). Bấm Cài đặt để soạn lại.
      </p>
    );
  }
  const { vocabItemIds, frontSide, showPinyinOnFront, shuffle, autoSpeak } =
    parsed.data;
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Layers className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">
          {vocabItemIds.length}/{vocabCount} từ vựng · mặt trước{" "}
          {frontSide === "chinese" ? "chữ Hán" : "nghĩa"}
        </p>
        <p className="text-sm text-muted-foreground">
          {[
            showPinyinOnFront && "hiện pinyin",
            shuffle && "xáo trộn",
            autoSpeak && "tự đọc",
          ]
            .filter(Boolean)
            .join(" · ") || "Không có tùy chọn thêm"}
        </p>
      </div>
    </div>
  );
}

function ListeningBlockPreview({
  block,
  vocabCount,
  sentenceCount,
}: {
  block: { config: unknown };
  vocabCount: number;
  sentenceCount: number;
}) {
  const parsed = parseListeningConfig(block.config);
  if (!parsed.ok) {
    return (
      <p className="text-sm text-warning">
        Cấu hình không hợp lệ ({parsed.error}). Bấm Cài đặt để soạn lại.
      </p>
    );
  }
  const { source, vocabItemIds, sentenceItemIds, answerMode, maxReplays } =
    parsed.data;
  const count =
    source === "sentence" ? sentenceItemIds.length : vocabItemIds.length;
  const total = source === "sentence" ? sentenceCount : vocabCount;
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Headphones className="h-4 w-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">
          {count}/{total} {source === "sentence" ? "câu" : "từ vựng"} · nhập{" "}
          {answerMode === "chinese" ? "chữ Hán" : "pinyin"}
        </p>
        <p className="text-sm text-muted-foreground">
          {maxReplays > 0
            ? `Tối đa ${maxReplays} lần nghe lại`
            : "Nghe lại không giới hạn"}
        </p>
      </div>
    </div>
  );
}

function ExpandableTextField({
  id,
  name,
  defaultValue,
  placeholder,
  rows = 1,
  className,
  ariaInvalid,
}: {
  id?: string;
  name: string;
  defaultValue?: string | null;
  placeholder?: string;
  rows?: number;
  className?: string;
  ariaInvalid?: boolean;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [expanded, setExpanded] = useState(false);
  const [focused, setFocused] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useModalScrollLock(expanded);

  useEffect(() => {
    if (expanded) textareaRef.current?.focus();
  }, [expanded]);

  return (
    <>
      {expanded && (
        <div
          className="fixed inset-0 !mt-0 z-[60] cursor-default bg-black/50"
          aria-hidden="true"
        />
      )}
      <div
        role={expanded ? "dialog" : undefined}
        aria-modal={expanded ? true : undefined}
        aria-label={expanded ? "Ô nhập văn bản mở rộng" : undefined}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setFocused(false);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && expanded) setExpanded(false);
        }}
        className={
          expanded
            ? "fixed inset-x-4 top-[20%] bottom-[20%] z-[61] flex flex-col gap-2 rounded-xl border bg-background p-3 shadow-xl sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:h-1/2 sm:w-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:p-4"
            : "flex flex-col gap-1"
        }
      >
        {expanded ? (
          <>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 px-2 text-xs"
                onClick={() => setExpanded(false)}
                aria-label="Thu nhỏ ô nhập"
                title="Thu nhỏ ô nhập"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Thu nhỏ
              </Button>
            </div>
            <textarea
              id={id}
              ref={textareaRef}
              name={name}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={placeholder}
              aria-invalid={ariaInvalid || undefined}
              rows={Math.max(rows, 8)}
              className={[
                "flex min-h-0 w-full flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive",
                className,
              ]
                .filter(Boolean)
                .join(" ")}
            />
          </>
        ) : (
          <div className="relative">
            <textarea
              id={id}
              ref={textareaRef}
              name={name}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={placeholder}
              aria-invalid={ariaInvalid || undefined}
              rows={rows}
              className={[
                rows === 1
                  ? "flex h-10 min-h-10 w-full resize-none overflow-hidden whitespace-nowrap rounded-md border border-input bg-background px-3 py-2 pr-10 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive"
                  : "flex min-h-0 w-full resize-none rounded-md border border-input bg-background px-3 py-2 pr-10 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive",
                className,
              ]
                .filter(Boolean)
                .join(" ")}
            />
            {focused && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1 h-8 w-8 border border-input bg-background shadow-sm hover:bg-muted"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setExpanded(true)}
                aria-label="Phóng to ô nhập"
                title="Phóng to ô nhập"
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function LessonAudioScriptModal({
  mode,
  script,
  lessonId,
  onClose,
}: {
  mode: VocabModalMode;
  script: any | null;
  lessonId: string;
  onClose: () => void;
}) {
  const fetcher = useFetcher<{
    error?: string;
    field?: string;
    success?: boolean;
  }>();
  const isLoading = fetcher.state !== "idle";
  const isEdit = mode === "edit";
  const isDelete = mode === "delete";
  const initialSpeakers = isEdit
    ? (script?.speakers ?? [])
    : [
        { speakerName: "Người 1", chinese: "", pinyin: "", translation: "" },
        { speakerName: "Người 2", chinese: "", pinyin: "", translation: "" },
      ];
  const [speakers, setSpeakers] = useState<any[]>(initialSpeakers);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.success) onClose();
  }, [fetcher.state, fetcher.data, onClose]);

  const addSpeaker = () => {
    const nextIndex = speakers.length + 1;
    setSpeakers([
      ...speakers,
      {
        speakerName: `Người ${nextIndex}`,
        chinese: "",
        pinyin: "",
        translation: "",
      },
    ]);
  };

  const removeSpeaker = (index: number) => {
    if (speakers.length <= 1) return;
    setSpeakers(speakers.filter((_, i) => i !== index));
  };

  if (!mode) return null;

  if (isDelete) {
    return (
      <Overlay onClose={onClose}>
        <div className="space-y-4">
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-bold">Xóa bài khóa</h2>
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            <p>
              Xóa đoạn nghe <strong>{script?.title}</strong>? Học viên sẽ mất
              phần script và file nghe liên kết.
            </p>
          </div>
          <fetcher.Form method="post">
            <input type="hidden" name="intent" value="lesson-script-delete" />
            <input
              type="hidden"
              name="lessonAudioScriptId"
              value={script?.id}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isLoading}
              >
                Hủy
              </Button>
              <Button type="submit" variant="destructive" disabled={isLoading}>
                {isLoading && (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                )}
                Xóa bài khóa
              </Button>
            </div>
          </fetcher.Form>
        </div>
      </Overlay>
    );
  }

  return (
    <Overlay onClose={onClose}>
      <fetcher.Form
        method="post"
        encType="multipart/form-data"
        noValidate
        className="space-y-4 max-w-2xl"
      >
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-bold">
            {isEdit ? "Chỉnh sửa Bài khóa" : "Thêm Bài khóa"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {fetcher.data?.error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        )}
        <input
          type="hidden"
          name="intent"
          value={isEdit ? "lesson-script-edit" : "lesson-script-create"}
        />
        <input
          type="hidden"
          name="lessonAudioScriptId"
          value={script?.id ?? ""}
        />
        <input type="hidden" name="lessonId" value={lessonId} />

        <div className="space-y-2">
          <Label htmlFor="lesson-script-title">
            Tiêu đề bài khóa <span className="text-destructive">*</span>
          </Label>
          <ExpandableTextField
            id="lesson-script-title"
            name="title"
            defaultValue={script?.title ?? ""}
            placeholder="Bài khóa 1"
            className="text-lg"
            ariaInvalid={fetcher.data?.field === "title"}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="lesson-script-audioUrl">
            Link audio{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (tùy chọn)
            </span>
          </Label>
          <ExpandableTextField
            id="lesson-script-audioUrl"
            name="audioUrl"
            defaultValue={script?.audioUrl ?? ""}
            placeholder="https://..."
            ariaInvalid={fetcher.data?.field === "audioUrl"}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="lesson-script-audioFile">
            Upload file audio{" "}
            <span className="text-muted-foreground font-normal text-xs">
              (tùy chọn)
            </span>
          </Label>
          <Input
            id="lesson-script-audioFile"
            name="audioFile"
            type="file"
            accept="audio/*"
            aria-invalid={fetcher.data?.field === "audioUrl" || undefined}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <input
              id="lesson-script-showScript"
              name="showScript"
              type="checkbox"
              defaultChecked={isEdit ? (script?.showScript ?? true) : true}
              className="h-4 w-4"
            />
            <Label htmlFor="lesson-script-showScript">
              Hiển thị script cho học viên
            </Label>
          </div>
        </div>

        <div className="rounded-lg border p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold uppercase tracking-wide text-primary">
              Người nói
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addSpeaker}
            >
              + Thêm người
            </Button>
          </div>
          {speakers.map((sp: any, i: number) => (
            <div
              key={`${sp.id ?? "new"}-${i}`}
              className="grid gap-3 rounded-lg border bg-muted/20 p-3"
            >
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeSpeaker(i)}
                  className="text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  Xóa người
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>
                    Tên người {i + 1}{" "}
                    <span className="text-muted-foreground font-normal text-xs">
                      (tùy chọn)
                    </span>
                  </Label>
                  <ExpandableTextField
                    name="speakerName"
                    defaultValue={sp.speakerName ?? `Người ${i + 1}`}
                    placeholder="Người 1"
                  />
                </div>
                <div className="space-y-2">
                  <Label>
                    Chữ Hán <span className="text-destructive">*</span>
                  </Label>
                  <ExpandableTextField
                    name="speakerChinese"
                    defaultValue={sp.chinese ?? ""}
                    placeholder="你好"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>
                    Pinyin <span className="text-destructive">*</span>
                  </Label>
                  <ExpandableTextField
                    name="speakerPinyin"
                    defaultValue={sp.pinyin ?? ""}
                    placeholder="nǐ hǎo"
                    className="pinyin-text"
                  />
                </div>
                <div className="space-y-2">
                  <Label>
                    Nghĩa tiếng Việt <span className="text-destructive">*</span>
                  </Label>
                  <ExpandableTextField
                    name="speakerTranslation"
                    defaultValue={sp.translation ?? ""}
                    placeholder="Xin chào"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
          >
            Hủy
          </Button>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
            {isEdit ? "Lưu thay đổi" : "Thêm bài khóa"}
          </Button>
        </div>
      </fetcher.Form>
    </Overlay>
  );
}

// ─── Trang ───────────────────────────────────────────────────────────────────

export default function AdminLessonDetail() {
  const { user, lesson, lessonNumber, phoneticsSections, hskPractice } =
    useLoaderData<typeof loader>();
  const moveFetcher = useFetcher();
  const [activeSettingsTab, setActiveSettingsTab] =
    useState<LessonSettingsTab>("vocabulary");
  const lessonSettingsTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const phoneticsFetcher = useFetcher<{
    phoneticsError?: string;
    phoneticsSaved?: boolean;
  }>();
  const [vocabMode, setVocabMode] = useState<VocabModalMode>(null);
  const [selectedVocab, setSelectedVocab] = useState<VocabRow | null>(null);
  const [sentenceMode, setSentenceMode] = useState<VocabModalMode>(null);
  const [selectedSentence, setSelectedSentence] = useState<SentenceRow | null>(
    null,
  );
  const [scriptMode, setScriptMode] = useState<VocabModalMode>(null);
  const [selectedScript, setSelectedScript] = useState<any | null>(null);
  const [showAllVocab, setShowAllVocab] = useState(false);
  const [showAllSentences, setShowAllSentences] = useState(false);
  const [showPhoneticsSectionForm, setShowPhoneticsSectionForm] =
    useState(false);
  const [editingPhoneticsSectionId, setEditingPhoneticsSectionId] = useState<
    string | null
  >(null);
  const [phoneticsQuestionDialog, setPhoneticsQuestionDialog] = useState<{
    sectionId: string;
    questionId?: string;
  } | null>(null);
  const [
    creatingPhoneticsQuestionSectionId,
    setCreatingPhoneticsQuestionSectionId,
  ] = useState<string | null>(null);

  const openVocab = (mode: VocabModalMode, v: VocabRow | null = null) => {
    setSelectedVocab(v);
    setVocabMode(mode);
  };
  const closeVocab = useCallback(() => {
    setVocabMode(null);
    setSelectedVocab(null);
  }, []);
  const openSentence = (mode: VocabModalMode, s: SentenceRow | null = null) => {
    setSelectedSentence(s);
    setSentenceMode(mode);
  };
  const closeSentence = useCallback(() => {
    setSentenceMode(null);
    setSelectedSentence(null);
  }, []);
  const openLessonScript = (mode: VocabModalMode, s: any | null = null) => {
    setSelectedScript(s);
    setScriptMode(mode);
  };
  const closeLessonScript = useCallback(() => {
    setScriptMode(null);
    setSelectedScript(null);
  }, []);
  const closePhoneticsSectionManager = () => {
    setEditingPhoneticsSectionId(null);
    setPhoneticsQuestionDialog(null);
    setCreatingPhoneticsQuestionSectionId(null);
  };

  const moveVocab = (vocabId: string, direction: "up" | "down") =>
    moveFetcher.submit(
      { intent: "vocab-move", vocabId, direction },
      { method: "post" },
    );
  const moveSentence = (sentenceId: string, direction: "up" | "down") =>
    moveFetcher.submit(
      { intent: "sentence-move", sentenceId, direction },
      { method: "post" },
    );

  const hasVocab = lesson.content.length > 0;
  const hasSentences = lesson.sentences.length > 0;
  const hasGrammar = lesson.grammarSections.length > 0;
  const testTimeLabel =
    lesson.test?.timeLimitMinutes === null
      ? "Không giới hạn thời gian"
      : `${lesson.test?.timeLimitMinutes ?? 30} phút`;

  // Track các blocks hiện có theo type (unique constraint đảm bảo tối đa 1 block/type)
  const flashcardBlock = lesson.learningBlocks.find(
    (b) => b.type === "FLASHCARD",
  );
  const listeningBlock = lesson.learningBlocks.find(
    (b) => b.type === "LISTENING",
  );
  const workbookBlock = lesson.learningBlocks.find(
    (b) => b.type === "WORKBOOK",
  );
  const phoneticsSectionCount = phoneticsSections.length;
  const phoneticsQuestionCount = phoneticsSections.reduce(
    (count, section) => count + section.questions.length,
    0,
  );
  const visibleSettingsTabs = hskPractice
    ? LESSON_SETTINGS_TABS
    : LESSON_SETTINGS_TABS.filter((tab) => tab.id !== "hskPractice");
  const lessonSettingsTabCounts: Partial<Record<LessonSettingsTab, number>> = {
    vocabulary: lesson.content.length,
    flashcard: Number(Boolean(flashcardBlock)),
    listening: lesson.sentences.length,
    lesson: lesson.audioScripts.length,
    phonetics: phoneticsSectionCount,
    grammar: lesson.grammarSections.length,
    workbook: Number(Boolean(workbookBlock)),
    review: lesson.content.length,
  };

  const handleSettingsTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex = index;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % visibleSettingsTabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (index - 1 + visibleSettingsTabs.length) %
        visibleSettingsTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = visibleSettingsTabs.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const nextTab = visibleSettingsTabs[nextIndex];
    setActiveSettingsTab(nextTab.id);
    lessonSettingsTabRefs.current[nextIndex]?.focus();
  };

  return (
    <>
      <AppShell user={user}>
        <div className="space-y-6 max-w-4xl">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-2">
              <Link to={`/admin/courses/${lesson.courseId}/lessons`}>
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Quay lại danh sách bài học
              </Link>
            </Button>
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
              <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                HSK {lesson.course.hskLevel}
              </span>
              <span>Bài {lessonNumber}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              {lesson.title}
            </h1>
            <p className="text-xl text-muted-foreground font-mono mt-1">
              {lesson.subtitle}
            </p>
          </div>

          <div className="-mx-1 overflow-x-auto px-1">
            <div
              role="tablist"
              aria-label="Nhóm cài đặt bài học"
              className="flex min-w-max border-b"
            >
              {visibleSettingsTabs.map((tab, index) => {
                const isActive = activeSettingsTab === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    ref={(element) => {
                      lessonSettingsTabRefs.current[index] = element;
                    }}
                    id={`lesson-settings-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls={`lesson-settings-panel-${tab.id}`}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => setActiveSettingsTab(tab.id)}
                    onKeyDown={(event) =>
                      handleSettingsTabKeyDown(event, index)
                    }
                    className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                      isActive
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{tab.label}</span>
                    {lessonSettingsTabCounts[tab.id] !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                          isActive
                            ? "bg-primary/10 text-primary"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {lessonSettingsTabCounts[tab.id]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            id="lesson-settings-panel-vocabulary"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-vocabulary"
            tabIndex={0}
            hidden={activeSettingsTab !== "vocabulary"}
            className="space-y-6"
          >
          {/* Từ vựng */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <BookOpen className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">
                      Từ vựng{" "}
                      <span className="text-sm font-normal text-muted-foreground">
                        ({lesson.content.length})
                      </span>
                    </CardTitle>
                  </div>
                  <CardDescription>Học viên xem ở tab Từ vựng.</CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openVocab("create")}
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Thêm từ
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {!hasVocab ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <BookOpen className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">Chưa có từ vựng</p>
                  <p className="text-sm text-muted-foreground mt-1 mb-4">
                    Thêm từ vựng trước để bật tab cho học viên.
                  </p>
                  <Button size="sm" onClick={() => openVocab("create")}>
                    <Plus className="h-4 w-4 mr-1.5" />
                    Thêm từ vựng đầu tiên
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {(showAllVocab
                    ? lesson.content
                    : lesson.content.slice(0, 5)
                  ).map((v, i) => (
                    <div
                      key={v.id}
                      className="flex items-center gap-3 rounded-lg border p-3"
                    >
                      <div className="flex flex-col">
                        <button
                          onClick={() => moveVocab(v.id, "up")}
                          disabled={i === 0}
                          className="text-muted-foreground hover:text-foreground disabled:opacity-30"
                          title="Lên trên"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => moveVocab(v.id, "down")}
                          disabled={i === lesson.content.length - 1}
                          className="text-muted-foreground hover:text-foreground disabled:opacity-30"
                          title="Xuống dưới"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <p className="hanzi-display text-xl font-medium">{v.chinese}</p>
                          <p className="pinyin-text text-sm text-primary">
                            {v.pinyin}
                          </p>
                          {(
                            (v as any).wordTypes ??
                            ((v as any).wordType ? [(v as any).wordType] : [])
                          ).map((type: WordType) => (
                            <Badge
                              key={type}
                              variant="outline"
                              className="text-xs font-normal"
                            >
                              {WORD_TYPE_META[type].label}
                            </Badge>
                          ))}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {v.translation}
                        </p>
                        {v.note && (
                          <p className="text-xs text-muted-foreground italic mt-0.5">
                            {v.note}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Nghe thử"
                          onClick={() => speakChinese(v.chinese, v.audioUrl)}
                        >
                          <Volume2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Sửa"
                          onClick={() => openVocab("edit", v as VocabRow)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Xóa"
                          onClick={() => openVocab("delete", v as VocabRow)}
                          className="hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  {lesson.content.length > 5 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full"
                      onClick={() => setShowAllVocab(!showAllVocab)}
                    >
                      {showAllVocab
                        ? "Thu gọn"
                        : `Xem tất cả ${lesson.content.length} từ`}
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
          </div>

          <div
            id="lesson-settings-panel-flashcard"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-flashcard"
            tabIndex={0}
            hidden={activeSettingsTab !== "flashcard"}
            className="space-y-6"
          >
          {/* Flashcard */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Layers className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">Flashcard</CardTitle>
                  </div>
                  <CardDescription>
                    Học viên xem ở tab Flashcard.{" "}
                    {hasVocab
                      ? "Bấm nút bên phải để bật/cài đặt."
                      : "Cần có từ vựng để bật Flashcard."}
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!hasVocab}
                  asChild={hasVocab}
                >
                  {hasVocab ? (
                    <Link
                      to={
                        flashcardBlock
                          ? `/admin/lessons/${lesson.id}/blocks/${flashcardBlock.id}/edit`
                          : `/admin/lessons/${lesson.id}/blocks/new?type=FLASHCARD`
                      }
                    >
                      <Settings className="h-4 w-4 mr-1.5" />
                      Cài đặt
                    </Link>
                  ) : (
                    <>
                      <Settings className="h-4 w-4 mr-1.5" />
                      Cài đặt
                    </>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {!hasVocab ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <Layers className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">
                    Cần có từ vựng để bật Flashcard
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Thêm từ vựng ở card bên trên trước.
                  </p>
                </div>
              ) : !flashcardBlock ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <Layers className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">Tab Flashcard chưa bật</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Bấm &quot;Bật tab Flashcard&quot; để chọn từ vựng và cấu
                    hình.
                  </p>
                </div>
              ) : (
                <FlashcardBlockPreview
                  block={flashcardBlock}
                  vocabCount={lesson.content.length}
                />
              )}
            </CardContent>
          </Card>
          </div>

          <div
            id="lesson-settings-panel-listening"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-listening"
            tabIndex={0}
            hidden={activeSettingsTab !== "listening"}
            className="space-y-6"
          >
          {/* Nghe câu */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Headphones className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">Nghe câu</CardTitle>
                  </div>
                  <CardDescription>
                    Học viên xem ở tab Nghe câu.{" "}
                    {hasVocab || hasSentences
                      ? "Bấm nút bên phải để bật/cài đặt."
                      : "Cần có từ vựng hoặc câu mẫu để bật."}
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!hasVocab && !hasSentences}
                  asChild={hasVocab || hasSentences}
                >
                  {hasVocab || hasSentences ? (
                    <Link
                      to={
                        listeningBlock
                          ? `/admin/lessons/${lesson.id}/blocks/${listeningBlock.id}/edit`
                          : `/admin/lessons/${lesson.id}/blocks/new?type=LISTENING`
                      }
                    >
                      <Settings className="h-4 w-4 mr-1.5" />
                      Cài đặt
                    </Link>
                  ) : (
                    <>
                      <Settings className="h-4 w-4 mr-1.5" />
                      Cài đặt
                    </>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {!hasVocab && !hasSentences ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <Headphones className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">
                    Cần có từ vựng hoặc câu mẫu để bật Nghe câu
                  </p>
                </div>
              ) : !listeningBlock ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <Headphones className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">Tab Nghe câu chưa bật</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Bấm &quot;Bật tab Nghe câu&quot; để chọn nguồn và cấu hình.
                  </p>
                </div>
              ) : (
                <ListeningBlockPreview
                  block={listeningBlock}
                  vocabCount={lesson.content.length}
                  sentenceCount={lesson.sentences.length}
                />
              )}

              {/* Kho câu mẫu — nguồn dữ liệu cho Nghe câu, ngoài kho từ vựng đã có ở trên */}
              <div className="rounded-lg border p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">
                    Kho câu mẫu{" "}
                    <span className="text-muted-foreground font-normal">
                      ({lesson.sentences.length})
                    </span>
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openSentence("create")}
                  >
                    <Plus className="h-4 w-4 mr-1.5" />
                    Thêm câu
                  </Button>
                </div>
                {!hasSentences ? (
                  <p className="text-sm text-muted-foreground">
                    Không bắt buộc — Nghe câu có thể dùng từ vựng thay thế.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(showAllSentences
                      ? lesson.sentences
                      : lesson.sentences.slice(0, 5)
                    ).map((s, i) => (
                      <div
                        key={s.id}
                        className="flex items-center gap-3 rounded-lg border p-3"
                      >
                        <div className="flex flex-col">
                          <button
                            onClick={() => moveSentence(s.id, "up")}
                            disabled={i === 0}
                            className="text-muted-foreground hover:text-foreground disabled:opacity-30"
                            title="Lên trên"
                          >
                            <ChevronUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => moveSentence(s.id, "down")}
                            disabled={i === lesson.sentences.length - 1}
                            className="text-muted-foreground hover:text-foreground disabled:opacity-30"
                            title="Xuống dưới"
                          >
                            <ChevronDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="hanzi-display text-lg font-medium">{s.chinese}</p>
                          <p className="pinyin-text text-sm text-primary">
                            {s.pinyin}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {s.translation}
                          </p>
                          {s.note && (
                            <p className="text-xs text-muted-foreground italic mt-0.5">
                              {s.note}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Nghe thử"
                            onClick={() => speakChinese(s.chinese, s.audioUrl)}
                          >
                            <Volume2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Sửa"
                            onClick={() =>
                              openSentence("edit", s as SentenceRow)
                            }
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Xóa"
                            onClick={() =>
                              openSentence("delete", s as SentenceRow)
                            }
                            className="hover:text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                    {lesson.sentences.length > 5 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full"
                        onClick={() => setShowAllSentences(!showAllSentences)}
                      >
                        {showAllSentences
                          ? "Thu gọn"
                          : `Xem tất cả ${lesson.sentences.length} câu`}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
          </div>

          <div
            id="lesson-settings-panel-lesson"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-lesson"
            tabIndex={0}
            hidden={activeSettingsTab !== "lesson"}
            className="space-y-6"
          >
          {/* Bài khóa */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <BookOpen className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">Bài khóa</CardTitle>
                  </div>
                  <CardDescription>
                    Quản lý file nghe, script, học viên có thể ẩn/hiện script và
                    chấm phát âm.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openLessonScript("create")}
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Thêm bài khóa
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {lesson.audioScripts.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <BookOpen className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">Chưa có Bài khóa nào</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Thêm đoạn nghe + script để học viên nghe, đọc và chấm phát
                    âm.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {lesson.audioScripts.map((script) => (
                    <div key={script.id} className="rounded-lg border p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-base">
                            {script.title}
                          </p>
                          <p className="text-xs text-muted-foreground font-mono mt-1">
                            {script.audioUrl ?? "Chưa có file audio"}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-bold text-muted-foreground">
                              {script.speakers.length} người nói
                            </span>
                          </div>
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Sửa"
                            onClick={() => openLessonScript("edit", script)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Xóa"
                            onClick={() => openLessonScript("delete", script)}
                            className="hover:text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          </div>

          <div
            id="lesson-settings-panel-phonetics"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-phonetics"
            tabIndex={0}
            hidden={activeSettingsTab !== "phonetics"}
            className="space-y-6"
          >
          {/* Ngữ âm */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2 mb-1">
                <AudioLines className="h-4 w-4 text-muted-foreground" />
                <CardTitle className="text-base">Ngữ âm</CardTitle>
              </div>
              <CardDescription>
                Cài đặt các phần luyện thanh mẫu, vận mẫu và thanh điệu cho tab
                Ngữ âm của học viên.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
                <Badge
                  variant={phoneticsSectionCount > 0 ? "default" : "outline"}
                >
                  {phoneticsSectionCount > 0
                    ? `${phoneticsSectionCount} phần · ${phoneticsQuestionCount} câu`
                    : "Chưa bật tab Ngữ âm"}
                </Badge>
                {phoneticsFetcher.data?.phoneticsSaved && (
                  <span role="status" className="text-sm text-emerald-700">
                    Đã lưu cấu hình Ngữ âm.
                  </span>
                )}
              </div>

              {phoneticsFetcher.data?.phoneticsError && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                >
                  {phoneticsFetcher.data.phoneticsError}
                </div>
              )}

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mb-4"
                onClick={() => setShowPhoneticsSectionForm(true)}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Thêm phần luyện tập
              </Button>
              {showPhoneticsSectionForm && (
                <Overlay
                  onClose={() => setShowPhoneticsSectionForm(false)}
                  className="max-w-2xl"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-semibold">
                      Thêm phần luyện tập
                    </h2>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Đóng"
                      onClick={() => setShowPhoneticsSectionForm(false)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <phoneticsFetcher.Form method="post" className="space-y-3">
                    <input
                      type="hidden"
                      name="intent"
                      value="phonetics-section-create"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="phonetics-new-section-title">
                          Tên phần
                        </Label>
                        <Input
                          id="phonetics-new-section-title"
                          name="title"
                          required
                          placeholder="Ví dụ: Thanh mẫu"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="phonetics-new-section-audio">
                          URL audio (không bắt buộc)
                        </Label>
                        <Input
                          id="phonetics-new-section-audio"
                          name="audio"
                          type="url"
                          placeholder="https://..."
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="phonetics-new-section-description">
                          Mô tả
                        </Label>
                        <Input
                          id="phonetics-new-section-description"
                          name="description"
                          placeholder="Hướng dẫn ngắn cho phần này"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={phoneticsFetcher.state !== "idle"}
                      >
                        <Plus className="mr-1.5 h-4 w-4" />
                        Thêm phần
                      </Button>
                    </div>
                  </phoneticsFetcher.Form>
                </Overlay>
              )}

              {phoneticsSections.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <AudioLines className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
                  <p className="text-sm font-medium">Chưa có phần Ngữ âm</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Tạo một phần rồi thêm từng câu hỏi vào đó.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {phoneticsSections.map((section, sectionIndex) => (
                    <section key={section.id} className="rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold">
                          {sectionIndex + 1}. {section.title}
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            {section.questions.length} câu
                          </span>
                        </h3>
                        <phoneticsFetcher.Form method="post">
                          <input
                            type="hidden"
                            name="intent"
                            value="phonetics-section-delete"
                          />
                          <input
                            type="hidden"
                            name="sectionId"
                            value={section.id}
                          />
                          <Button
                            type="submit"
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            disabled={phoneticsFetcher.state !== "idle"}
                          >
                            <Trash2 className="mr-1.5 h-4 w-4" />
                            Xóa phần
                          </Button>
                        </phoneticsFetcher.Form>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        onClick={() => setEditingPhoneticsSectionId(section.id)}
                      >
                        <Settings className="mr-1.5 h-4 w-4" />
                        Quản lý câu hỏi và thông tin phần
                      </Button>
                      {editingPhoneticsSectionId === section.id && (
                        <Overlay
                          onClose={closePhoneticsSectionManager}
                          className="max-w-4xl"
                        >
                          <div className="mb-4 flex items-center justify-between">
                            <h2 className="text-lg font-semibold">
                              {section.title} · Quản lý Ngữ âm
                            </h2>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label="Đóng"
                              onClick={closePhoneticsSectionManager}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                          <div className="space-y-4">
                            <phoneticsFetcher.Form
                              method="post"
                              className="grid gap-3 rounded-md bg-muted/20 p-3 sm:grid-cols-2"
                            >
                              <input
                                type="hidden"
                                name="intent"
                                value="phonetics-section-edit"
                              />
                              <input
                                type="hidden"
                                name="sectionId"
                                value={section.id}
                              />
                              <div className="space-y-1.5">
                                <Label
                                  htmlFor={`phonetics-section-title-${section.id}`}
                                >
                                  Tên phần
                                </Label>
                                <Input
                                  id={`phonetics-section-title-${section.id}`}
                                  name="title"
                                  required
                                  defaultValue={section.title}
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label
                                  htmlFor={`phonetics-section-audio-${section.id}`}
                                >
                                  URL audio
                                </Label>
                                <Input
                                  id={`phonetics-section-audio-${section.id}`}
                                  name="audio"
                                  type="url"
                                  defaultValue={section.audio ?? ""}
                                  placeholder="https://..."
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label
                                  htmlFor={`phonetics-section-description-${section.id}`}
                                >
                                  Mô tả
                                </Label>
                                <Input
                                  id={`phonetics-section-description-${section.id}`}
                                  name="description"
                                  defaultValue={section.description}
                                />
                              </div>
                              <div className="sm:col-span-2 flex justify-end">
                                <Button
                                  type="submit"
                                  size="sm"
                                  variant="outline"
                                  disabled={phoneticsFetcher.state !== "idle"}
                                >
                                  Lưu thông tin phần
                                </Button>
                              </div>
                            </phoneticsFetcher.Form>

                            <div className="space-y-2">
                              {section.questions.length === 0 ? (
                                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                                  Phần này chưa có câu hỏi.
                                </p>
                              ) : (
                                section.questions.map(
                                  (question, questionIndex) => (
                                    <div
                                      key={question.id}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
                                    >
                                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                                        <span>
                                          Câu {questionIndex + 1} ·{" "}
                                          {question.type === "TONE"
                                            ? "Thanh điệu"
                                            : question.type === "INITIAL"
                                              ? "Thanh mẫu"
                                              : "Vận mẫu"}
                                        </span>
                                        <span className="font-normal text-muted-foreground">
                                          {question.full}
                                        </span>
                                      </div>
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          setPhoneticsQuestionDialog({
                                            sectionId: section.id,
                                            questionId: question.id,
                                          })
                                        }
                                      >
                                        <Pencil className="mr-1.5 h-4 w-4" />
                                        Sửa
                                      </Button>
                                      {phoneticsQuestionDialog?.sectionId ===
                                        section.id &&
                                        phoneticsQuestionDialog.questionId ===
                                          question.id && (
                                          <Overlay
                                            onClose={() =>
                                              setPhoneticsQuestionDialog(null)
                                            }
                                            className="max-w-3xl"
                                          >
                                            <div className="mb-4 flex items-center justify-between">
                                              <h2 className="text-lg font-semibold">
                                                Sửa câu {questionIndex + 1}
                                              </h2>
                                              <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                aria-label="Đóng"
                                                onClick={() =>
                                                  setPhoneticsQuestionDialog(
                                                    null,
                                                  )
                                                }
                                              >
                                                <X className="h-4 w-4" />
                                              </Button>
                                            </div>
                                            <div className="space-y-3">
                                              <phoneticsFetcher.Form
                                                method="post"
                                                className="flex justify-end"
                                              >
                                                <input
                                                  type="hidden"
                                                  name="intent"
                                                  value="phonetics-question-delete"
                                                />
                                                <input
                                                  type="hidden"
                                                  name="sectionId"
                                                  value={section.id}
                                                />
                                                <input
                                                  type="hidden"
                                                  name="questionId"
                                                  value={question.id}
                                                />
                                                <Button
                                                  type="submit"
                                                  size="icon"
                                                  variant="ghost"
                                                  aria-label={`Xóa câu ${questionIndex + 1}`}
                                                  className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                  disabled={
                                                    phoneticsFetcher.state !==
                                                    "idle"
                                                  }
                                                >
                                                  <Trash2 className="h-4 w-4" />
                                                </Button>
                                              </phoneticsFetcher.Form>
                                              <phoneticsFetcher.Form
                                                method="post"
                                                className="grid gap-3 sm:grid-cols-2"
                                              >
                                                <input
                                                  type="hidden"
                                                  name="intent"
                                                  value="phonetics-question-edit"
                                                />
                                                <input
                                                  type="hidden"
                                                  name="sectionId"
                                                  value={section.id}
                                                />
                                                <input
                                                  type="hidden"
                                                  name="questionId"
                                                  value={question.id}
                                                />
                                                <div className="space-y-1.5">
                                                  <Label
                                                    htmlFor={`phonetics-question-type-${question.id}`}
                                                  >
                                                    Dạng câu
                                                  </Label>
                                                  <select
                                                    id={`phonetics-question-type-${question.id}`}
                                                    name="type"
                                                    defaultValue={
                                                      question.type === "TONE"
                                                        ? "tone"
                                                        : question.type ===
                                                            "INITIAL"
                                                          ? "initial"
                                                          : "final"
                                                    }
                                                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                                                  >
                                                    <option value="initial">
                                                      Thanh mẫu
                                                    </option>
                                                    <option value="final">
                                                      Vận mẫu
                                                    </option>
                                                    <option value="tone">
                                                      Thanh điệu
                                                    </option>
                                                  </select>
                                                </div>
                                                <div className="space-y-1.5">
                                                  <Label
                                                    htmlFor={`phonetics-question-given-${question.id}`}
                                                  >
                                                    Phần cho sẵn (thanh mẫu/vận
                                                    mẫu)
                                                  </Label>
                                                  <Input
                                                    id={`phonetics-question-given-${question.id}`}
                                                    name="given"
                                                    defaultValue={
                                                      question.given ?? ""
                                                    }
                                                  />
                                                </div>
                                                <div className="space-y-1.5">
                                                  <Label
                                                    htmlFor={`phonetics-question-answer-${question.id}`}
                                                  >
                                                    Đáp án cần điền (thanh
                                                    mẫu/vận mẫu)
                                                  </Label>
                                                  <Input
                                                    id={`phonetics-question-answer-${question.id}`}
                                                    name="answer"
                                                    defaultValue={
                                                      question.answer ?? ""
                                                    }
                                                  />
                                                </div>
                                                <div className="space-y-1.5">
                                                  <Label
                                                    htmlFor={`phonetics-question-syllable-${question.id}`}
                                                  >
                                                    Âm tiết không dấu (thanh
                                                    điệu)
                                                  </Label>
                                                  <Input
                                                    id={`phonetics-question-syllable-${question.id}`}
                                                    name="syllable"
                                                    defaultValue={
                                                      question.syllable ?? ""
                                                    }
                                                  />
                                                </div>
                                                <div className="space-y-1.5">
                                                  <Label
                                                    htmlFor={`phonetics-question-tone-${question.id}`}
                                                  >
                                                    Thanh điệu đúng
                                                  </Label>
                                                  <select
                                                    id={`phonetics-question-tone-${question.id}`}
                                                    name="answerTone"
                                                    defaultValue={String(
                                                      question.answerTone ?? 1,
                                                    )}
                                                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                                                  >
                                                    <option value="1">
                                                      Thanh 1
                                                    </option>
                                                    <option value="2">
                                                      Thanh 2
                                                    </option>
                                                    <option value="3">
                                                      Thanh 3
                                                    </option>
                                                    <option value="4">
                                                      Thanh 4
                                                    </option>
                                                  </select>
                                                </div>
                                                <div className="space-y-1.5">
                                                  <Label
                                                    htmlFor={`phonetics-question-full-${question.id}`}
                                                  >
                                                    Âm tiết hoàn chỉnh
                                                  </Label>
                                                  <Input
                                                    id={`phonetics-question-full-${question.id}`}
                                                    name="full"
                                                    required
                                                    defaultValue={question.full}
                                                  />
                                                </div>
                                                <div className="space-y-1.5">
                                                  <Label
                                                    htmlFor={`phonetics-question-audio-${question.id}`}
                                                  >
                                                    Nội dung phát audio
                                                  </Label>
                                                  <Input
                                                    id={`phonetics-question-audio-${question.id}`}
                                                    name="audioText"
                                                    required
                                                    defaultValue={
                                                      question.audioText
                                                    }
                                                  />
                                                </div>
                                                <div className="sm:col-span-2 flex justify-end">
                                                  <Button
                                                    type="submit"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={
                                                      phoneticsFetcher.state !==
                                                      "idle"
                                                    }
                                                  >
                                                    Lưu câu hỏi
                                                  </Button>
                                                </div>
                                              </phoneticsFetcher.Form>
                                            </div>
                                          </Overlay>
                                        )}
                                    </div>
                                  ),
                                )
                              )}
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setCreatingPhoneticsQuestionSectionId(
                                  section.id,
                                )
                              }
                            >
                              <Plus className="mr-1.5 h-4 w-4" />
                              Thêm câu hỏi
                            </Button>
                            {creatingPhoneticsQuestionSectionId ===
                              section.id && (
                              <Overlay
                                onClose={() =>
                                  setCreatingPhoneticsQuestionSectionId(null)
                                }
                                className="max-w-3xl"
                              >
                                <div className="mb-4 flex items-center justify-between">
                                  <h2 className="text-lg font-semibold">
                                    Thêm câu hỏi
                                  </h2>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Đóng"
                                    onClick={() =>
                                      setCreatingPhoneticsQuestionSectionId(
                                        null,
                                      )
                                    }
                                  >
                                    <X className="h-4 w-4" />
                                  </Button>
                                </div>
                                <phoneticsFetcher.Form
                                  method="post"
                                  className="grid gap-3 sm:grid-cols-2"
                                >
                                  <input
                                    type="hidden"
                                    name="intent"
                                    value="phonetics-question-create"
                                  />
                                  <input
                                    type="hidden"
                                    name="sectionId"
                                    value={section.id}
                                  />
                                  <div className="space-y-1.5">
                                    <Label
                                      htmlFor={`phonetics-new-question-type-${section.id}`}
                                    >
                                      Dạng câu
                                    </Label>
                                    <select
                                      id={`phonetics-new-question-type-${section.id}`}
                                      name="type"
                                      defaultValue="initial"
                                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                                    >
                                      <option value="initial">Thanh mẫu</option>
                                      <option value="final">Vận mẫu</option>
                                      <option value="tone">Thanh điệu</option>
                                    </select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label
                                      htmlFor={`phonetics-new-question-given-${section.id}`}
                                    >
                                      Phần cho sẵn (thanh mẫu/vận mẫu)
                                    </Label>
                                    <Input
                                      id={`phonetics-new-question-given-${section.id}`}
                                      name="given"
                                      placeholder="Ví dụ: à"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label
                                      htmlFor={`phonetics-new-question-answer-${section.id}`}
                                    >
                                      Đáp án (thanh mẫu/vận mẫu)
                                    </Label>
                                    <Input
                                      id={`phonetics-new-question-answer-${section.id}`}
                                      name="answer"
                                      placeholder="Ví dụ: d"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label
                                      htmlFor={`phonetics-new-question-syllable-${section.id}`}
                                    >
                                      Âm tiết không dấu (thanh điệu)
                                    </Label>
                                    <Input
                                      id={`phonetics-new-question-syllable-${section.id}`}
                                      name="syllable"
                                      placeholder="Ví dụ: lao"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label
                                      htmlFor={`phonetics-new-question-tone-${section.id}`}
                                    >
                                      Thanh đúng (thanh điệu)
                                    </Label>
                                    <select
                                      id={`phonetics-new-question-tone-${section.id}`}
                                      name="answerTone"
                                      defaultValue="1"
                                      className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                                    >
                                      <option value="1">Thanh 1</option>
                                      <option value="2">Thanh 2</option>
                                      <option value="3">Thanh 3</option>
                                      <option value="4">Thanh 4</option>
                                    </select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label
                                      htmlFor={`phonetics-new-question-full-${section.id}`}
                                    >
                                      Âm tiết hoàn chỉnh
                                    </Label>
                                    <Input
                                      id={`phonetics-new-question-full-${section.id}`}
                                      name="full"
                                      required
                                      placeholder="Ví dụ: dà"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label
                                      htmlFor={`phonetics-new-question-audio-${section.id}`}
                                    >
                                      Nội dung phát audio
                                    </Label>
                                    <Input
                                      id={`phonetics-new-question-audio-${section.id}`}
                                      name="audioText"
                                      required
                                      placeholder="Ví dụ: dà"
                                    />
                                  </div>
                                  <div className="sm:col-span-2 flex justify-end">
                                    <Button
                                      type="submit"
                                      size="sm"
                                      disabled={
                                        phoneticsFetcher.state !== "idle"
                                      }
                                    >
                                      <Plus className="mr-1.5 h-4 w-4" />
                                      Thêm câu hỏi
                                    </Button>
                                  </div>
                                </phoneticsFetcher.Form>
                              </Overlay>
                            )}
                          </div>
                        </Overlay>
                      )}
                    </section>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          </div>

          <div
            id="lesson-settings-panel-grammar"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-grammar"
            tabIndex={0}
            hidden={activeSettingsTab !== "grammar"}
            className="space-y-6"
          >
          {/* Ngữ pháp */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <GraduationCap className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">
                      Ngữ pháp{" "}
                      <span className="text-sm font-normal text-muted-foreground">
                        ({lesson.grammarSections.length})
                      </span>
                    </CardTitle>
                  </div>
                  <CardDescription>
                    Học viên xem ở tab Ngữ pháp.
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" asChild>
                  <Link to={`/admin/lessons/${lesson.id}/grammar`}>
                    <GraduationCap className="h-4 w-4 mr-1.5" />
                    Quản lý ngữ pháp
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {lesson.grammarSections.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <GraduationCap className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">
                    Chưa có phần ngữ pháp nào
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Mỗi phần gồm giải thích, công thức, ví dụ và câu hỏi luyện
                    tập.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {lesson.grammarSections.map((s, i) => (
                    <Link
                      key={s.id}
                      to={`/admin/lessons/${lesson.id}/grammar/${s.id}`}
                      className="flex items-center gap-3 rounded-lg border p-3 hover:bg-muted/50 transition-colors"
                    >
                      <span className="font-mono text-xs text-muted-foreground tabular-nums w-5 text-center">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{s.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {s.questions.length > 0
                            ? `${s.questions.length} câu luyện tập`
                            : "Chưa có câu luyện tập"}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          </div>

          <div
            id="lesson-settings-panel-translation"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-translation"
            tabIndex={0}
            hidden={activeSettingsTab !== "translation"}
            className="space-y-6"
          >
          {/* Luyện dịch */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Languages className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">Luyện dịch</CardTitle>
                  </div>
                  <CardDescription>
                    Học viên xem đề và nộp bài ở tab Luyện dịch.
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" asChild>
                  <Link to={`/admin/lessons/${lesson.id}/translations`}>
                    <Languages className="h-4 w-4 mr-1.5" />
                    Quản lý luyện dịch
                  </Link>
                </Button>
              </div>
            </CardHeader>
          </Card>
          </div>

          <div
            id="lesson-settings-panel-workbook"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-workbook"
            tabIndex={0}
            hidden={activeSettingsTab !== "workbook"}
            className="space-y-6"
          >
          {/* Sách bài tập */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <BookMarked className="h-4 w-4 text-muted-foreground" />
                    <CardTitle className="text-base">Sách bài tập</CardTitle>
                  </div>
                  <CardDescription>
                    Học viên xem ở tab Sách bài tập. Bấm nút bên phải để
                    bật/soạn nội dung.
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" asChild>
                  <Link
                    to={
                      workbookBlock
                        ? `/admin/lessons/${lesson.id}/blocks/${workbookBlock.id}/edit`
                        : `/admin/lessons/${lesson.id}/blocks/new?type=WORKBOOK`
                    }
                  >
                    <Settings className="h-4 w-4 mr-1.5" />
                    Cài đặt
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {!workbookBlock ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <BookMarked className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">
                    Tab Sách bài tập chưa bật
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Bấm &quot;Bật tab Sách bài tập&quot; để soạn các phần và câu
                    hỏi bài tập.
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <BookMarked className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">
                      {workbookBlock.title}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {(() => {
                        const cfg = workbookBlock.config as {
                          sections?: unknown[];
                        };
                        const count = Array.isArray(cfg?.sections)
                          ? cfg.sections.length
                          : 0;
                        return count > 0
                          ? `${count} phần bài tập`
                          : "Chưa có phần nào — bấm Chỉnh sửa để thêm";
                      })()}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          </div>

          <div
            id="lesson-settings-panel-review"
            role="tabpanel"
            aria-labelledby="lesson-settings-tab-review"
            tabIndex={0}
            hidden={activeSettingsTab !== "review"}
            className="space-y-6"
          >
          {/* Quiz sinh trực tiếp từ từ vựng của bài */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    Ôn từ vựng{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      ({lesson.content.length} từ)
                    </span>
                  </CardTitle>
                  <CardDescription>
                    Mỗi từ tạo một câu trắc nghiệm. Cài đặt điểm đạt và thời
                    gian làm bài cho học viên.
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" asChild>
                  <Link to={`/admin/lessons/${lesson.id}/test`}>
                    <ClipboardCheck className="h-4 w-4 mr-1.5" />
                    Cài đặt
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {lesson.content.length === 0 ? (
                <div className="rounded-lg border border-dashed p-8 text-center">
                  <ClipboardCheck className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">
                    Chưa có từ vựng để kiểm tra
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Thêm từ vựng cho bài học để tạo câu hỏi trong tab Ôn từ
                    vựng.
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-lg border p-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ClipboardCheck className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">
                      {lesson.test?.title ?? "Ôn từ vựng"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {lesson.content.length} câu · đạt{" "}
                      {lesson.test?.passScore ?? 50}% · {testTimeLabel}
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          </div>
          {hskPractice && (
            <div
              id="lesson-settings-panel-hskPractice"
              role="tabpanel"
              aria-labelledby="lesson-settings-tab-hskPractice"
              tabIndex={0}
              hidden={activeSettingsTab !== "hskPractice"}
            >
              <HskPracticeEditor data={hskPractice} />
            </div>
          )}
        </div>
      </AppShell>
      {/* `key` ép remount mỗi lần mở modal → fetcher mới, không giữ data lần trước */}
      <VocabModal
        key={
          vocabMode
            ? `vocab-${vocabMode}-${selectedVocab?.id ?? "new"}`
            : "vocab-closed"
        }
        mode={vocabMode}
        vocab={selectedVocab}
        onClose={closeVocab}
      />
      <SentenceModal
        key={
          sentenceMode
            ? `sentence-${sentenceMode}-${selectedSentence?.id ?? "new"}`
            : "sentence-closed"
        }
        mode={sentenceMode}
        sentence={selectedSentence}
        onClose={closeSentence}
      />
      <LessonAudioScriptModal
        key={
          scriptMode
            ? `lesson-script-${scriptMode}-${selectedScript?.id ?? "new"}`
            : "lesson-script-closed"
        }
        mode={scriptMode}
        script={selectedScript}
        lessonId={lesson.id}
        onClose={closeLessonScript}
      />
    </>
  );
}
