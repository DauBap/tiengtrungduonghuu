export type RadicalCategory = "people" | "nature" | "objects" | "other";

export interface Radical {
  id: string;
  hskLevel?: number;
  glyph: string;
  variant: string | null;
  name: string;
  pinyin: string;
  pronunciation: string;
  strokes: number;
  category: RadicalCategory;
  meaning: string;
  hint: string;
  exampleCharacters: string[];
  frequent?: boolean;
}

export interface RadicalVocabulary {
  id: string;
  hskLevel: number;
  courseCode: string;
  hskLabel: string;
  lesson: number;
  lessonTitle: string;
  chinese: string;
  pinyin: string;
  translation: string;
  audioUrl: string | null;
}

export interface RadicalExample extends RadicalVocabulary {
  matchedCharacter: string;
}

export const RADICALS: Radical[] = [
  {
    id: "r_ren",
    glyph: "亻",
    variant: "人 (rén)",
    name: "Bộ Nhân đứng",
    pinyin: "rén",
    pronunciation: "人",
    strokes: 2,
    category: "people",
    meaning: "Người, con người",
    hint: "Thường đứng bên trái chữ Hán, biểu thị các khái niệm hoặc hành động liên quan đến con người.",
    exampleCharacters: ["你", "们", "他", "住"],
  },
  {
    id: "r_nv",
    glyph: "女",
    variant: null,
    name: "Bộ Nữ",
    pinyin: "nǚ",
    pronunciation: "女",
    strokes: 3,
    category: "people",
    meaning: "Nữ giới, phụ nữ, con gái",
    hint: "Xuất hiện trong các chữ chỉ người thân nữ giới hoặc tính chất mềm mại, tốt đẹp.",
    exampleCharacters: ["她", "妈", "好", "姐"],
  },
  {
    id: "r_kou",
    glyph: "口",
    variant: null,
    name: "Bộ Khẩu",
    pinyin: "kǒu",
    pronunciation: "口",
    strokes: 3,
    category: "people",
    meaning: "Miệng, lời nói, cửa ra vào",
    hint: "Rất phổ biến ở HSK 1, dùng cho hành động ăn uống, gọi tên và trợ từ ngữ khí.",
    exampleCharacters: ["叫", "吗", "喝", "吃"],
  },
  {
    id: "r_yan",
    glyph: "讠",
    variant: "言 (yán)",
    name: "Bộ Ngôn",
    pinyin: "yán",
    pronunciation: "言",
    strokes: 2,
    category: "people",
    meaning: "Ngôn ngữ, lời nói, giao tiếp",
    hint: "Dạng giản thể 讠 đứng bên trái, liên quan trực tiếp đến việc nói năng, hỏi han.",
    exampleCharacters: ["说", "请", "谁", "谢"],
  },
  {
    id: "r_xin",
    glyph: "心",
    variant: "忄 (Tâm đứng)",
    name: "Bộ Tâm",
    pinyin: "xīn",
    pronunciation: "心",
    strokes: 4,
    category: "people",
    meaning: "Trái tim, tâm trạng, suy nghĩ",
    hint: "Nằm ở đáy chữ (心) hoặc bên trái (忄), biểu thị cảm xúc và hoạt động tư duy.",
    exampleCharacters: ["想", "爱", "忙", "怎"],
  },
  {
    id: "r_shou",
    glyph: "扌",
    variant: "手 (shǒu)",
    name: "Bộ Thủ gẩy",
    pinyin: "shǒu",
    pronunciation: "手",
    strokes: 3,
    category: "people",
    meaning: "Bàn tay, thao tác bằng tay",
    hint: "Đứng bên trái chữ Hán, chỉ các động tác thực hiện bằng tay.",
    exampleCharacters: ["打", "找"],
  },
  {
    id: "r_ri",
    glyph: "日",
    variant: null,
    name: "Bộ Nhật",
    pinyin: "rì",
    pronunciation: "日",
    strokes: 4,
    category: "nature",
    meaning: "Mặt trời, ngày, thời gian",
    hint: "Gắn với ánh sáng, thời gian trong ngày hoặc lịch biểu.",
    exampleCharacters: ["明", "晚", "是", "时"],
  },
  {
    id: "r_yue",
    glyph: "月",
    variant: null,
    name: "Bộ Nguyệt",
    pinyin: "yuè",
    pronunciation: "月",
    strokes: 4,
    category: "nature",
    meaning: "Mặt trăng, tháng, cơ thể",
    hint: "Chỉ tháng trong năm hoặc biến thể của bộ Nhục (thịt/cơ thể).",
    exampleCharacters: ["月", "有", "服", "期"],
  },
  {
    id: "r_shui",
    glyph: "氵",
    variant: "水 (shuǐ)",
    name: "Bộ Chấm thủy",
    pinyin: "shuǐ",
    pronunciation: "水",
    strokes: 3,
    category: "nature",
    meaning: "Nước, chất lỏng, dòng chảy",
    hint: "Ba nét chấm bên trái chữ Hán, biểu thị chất lỏng, tắm rửa hoặc trạng thái.",
    exampleCharacters: ["没", "汉", "洗", "漂"],
  },
  {
    id: "r_huo",
    glyph: "灬",
    variant: "火 (huǒ)",
    name: "Bộ Hỏa (4 chấm)",
    pinyin: "huǒ",
    pronunciation: "火",
    strokes: 4,
    category: "nature",
    meaning: "Lửa, hơi nóng, nhiệt độ",
    hint: "Bốn chấm dưới đáy chữ Hán là biến thể của bộ Hỏa, gợi sức nóng của ngọn lửa.",
    exampleCharacters: ["热", "点"],
  },
  {
    id: "r_mu",
    glyph: "木",
    variant: null,
    name: "Bộ Mộc",
    pinyin: "mù",
    pronunciation: "木",
    strokes: 4,
    category: "nature",
    meaning: "Cây cối, gỗ, vật làm từ gỗ",
    hint: "Xuất hiện trong tên cây, đồ dùng bằng gỗ hoặc trạng thái nghỉ ngơi bên gốc cây.",
    exampleCharacters: ["本", "杯", "休", "桌"],
  },
  {
    id: "r_men",
    glyph: "门",
    variant: "門 (mén)",
    name: "Bộ Môn",
    pinyin: "mén",
    pronunciation: "門",
    strokes: 3,
    category: "objects",
    meaning: "Cửa, cổng, không gian trong nhà",
    hint: "Bao quanh thành phần bên trong, gợi hình cánh cửa hai cánh.",
    exampleCharacters: ["问", "间"],
  },
  {
    id: "r_shi",
    glyph: "饣",
    variant: "食 (shí)",
    name: "Bộ Thực",
    pinyin: "shí",
    pronunciation: "食",
    strokes: 3,
    category: "objects",
    meaning: "Ăn uống, lương thực, quán ăn",
    hint: "Đứng bên trái chữ Hán, biểu thị đồ ăn hoặc địa điểm ăn uống.",
    exampleCharacters: ["饭", "馆"],
  },
  {
    id: "r_mian",
    glyph: "宀",
    variant: null,
    name: "Bộ Miên",
    pinyin: "mián",
    pronunciation: "宀",
    strokes: 3,
    category: "objects",
    meaning: "Mái nhà, nơi che chở, gia đình",
    hint: "Nằm trên đỉnh chữ Hán giống mái nhà che chở cho người và đồ vật bên dưới.",
    exampleCharacters: ["家", "字", "客"],
  },
  {
    id: "r_guang",
    glyph: "广",
    variant: null,
    name: "Bộ Nghiễm",
    pinyin: "guǎng",
    pronunciation: "广",
    strokes: 3,
    category: "objects",
    meaning: "Mái hiên, nhà cửa, không gian rộng",
    hint: "Che phía trên và bên trái chữ, chỉ công trình hoặc cửa hàng.",
    exampleCharacters: ["店", "床"],
  },
  {
    id: "r_che",
    glyph: "车",
    variant: "車 (chē)",
    name: "Bộ Xa",
    pinyin: "chē",
    pronunciation: "車",
    strokes: 4,
    category: "objects",
    meaning: "Xe cộ, phương tiện giao thông",
    hint: "Vừa là chữ độc lập vừa làm bộ thủ cho các phương tiện có bánh xe.",
    exampleCharacters: ["车"],
  },
  {
    id: "r_si",
    glyph: "纟",
    variant: "糸 (mì)",
    name: "Bộ Mịch",
    pinyin: "mì",
    pronunciation: "糸",
    strokes: 3,
    category: "objects",
    meaning: "Sợi tơ, dây buộc, cấp bậc, màu sắc",
    hint: "Đứng bên trái chữ, liên quan đến dệt may, liên kết hoặc thứ bậc.",
    exampleCharacters: ["级", "给"],
  },
  {
    id: "r_zou",
    glyph: "辶",
    variant: "辵 (chuò)",
    name: "Bộ Sước",
    pinyin: "chuò",
    pronunciation: "辵",
    strokes: 3,
    category: "nature",
    meaning: "Bước đi, di chuyển, khoảng cách",
    hint: "Đỡ phía dưới và bên trái chữ, biểu thị sự di chuyển hoặc khoảng cách xa gần.",
    exampleCharacters: ["这", "进", "远"],
  },
];

export const RADICAL_CATEGORIES: { id: RadicalCategory | "all"; label: string }[] = [
  { id: "all", label: "Tất cả nhóm" },
  { id: "people", label: "Con người & cảm xúc" },
  { id: "nature", label: "Thiên nhiên & thời gian" },
  { id: "objects", label: "Nhà cửa & đồ vật" },
  { id: "other", label: "Nhóm khác" },
];

export function getRadicalExamples(
  radical: Radical,
  vocabulary: RadicalVocabulary[],
): RadicalExample[] {
  const seen = new Set<string>();
  const examples = vocabulary.flatMap((word) => {
    const matchedCharacter = radical.exampleCharacters.find((character) =>
      word.chinese.includes(character),
    );
    if (!matchedCharacter) return [];

    const key = `${word.courseCode}:${word.lesson}:${word.chinese}:${word.pinyin.trim()}`;
    if (seen.has(key)) return [];
    seen.add(key);

    return [{ ...word, matchedCharacter }];
  });

  return examples.sort((left, right) =>
    left.hskLevel - right.hskLevel
    || left.courseCode.localeCompare(right.courseCode)
    || left.lesson - right.lesson
    || left.chinese.localeCompare(right.chinese, "zh-CN"),
  );
}

export function parseMasteredRadicalIds(
  value: string | null,
  radicals: readonly Radical[] = RADICALS,
): string[] {
  if (value === null) return [];

  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) {
    throw new TypeError("Tiến độ bộ thủ phải là một danh sách.");
  }

  const validIds = new Set(radicals.map(({ id }) => id));
  const legacyGlyphById = new Map(RADICALS.map(({ id, glyph }) => [id, glyph]));
  const migratedIds = parsed.flatMap((id) => {
    if (typeof id !== "string") return [];
    if (validIds.has(id)) return [id];

    const legacyGlyph = legacyGlyphById.get(id);
    if (!legacyGlyph) return [];
    return radicals
      .filter(({ glyph }) => glyph === legacyGlyph)
      .map(({ id: radicalId }) => radicalId);
  });
  return [...new Set(migratedIds)];
}
