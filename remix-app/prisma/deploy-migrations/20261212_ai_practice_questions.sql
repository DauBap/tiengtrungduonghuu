CREATE TABLE IF NOT EXISTS "AiPracticeQuestion" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT,
  "level" TEXT NOT NULL DEFAULT 'Tự thêm',
  "topic" TEXT NOT NULL DEFAULT 'Luyện tập',
  "hanzi" TEXT NOT NULL,
  "pinyin" TEXT NOT NULL DEFAULT '',
  "meaning" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AiPracticeQuestion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AiPracticeQuestion_ownerId_createdAt_idx"
ON "AiPracticeQuestion"("ownerId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'AiPracticeQuestion_ownerId_fkey'
      AND conrelid = 'public."AiPracticeQuestion"'::regclass
  ) THEN
    ALTER TABLE "AiPracticeQuestion"
    ADD CONSTRAINT "AiPracticeQuestion_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

INSERT INTO "AiPracticeQuestion"
  ("id", "level", "topic", "hanzi", "pinyin", "meaning", "createdAt", "updatedAt")
VALUES
  ('ai-qa-seed-01', 'HSK 1', 'Giới thiệu bản thân', '你叫什么名字？你是哪国人？', 'Nǐ jiào shénme míngzi? Nǐ shì nǎ guó rén?', 'Bạn tên là gì? Bạn là người nước nào?', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ai-qa-seed-02', 'HSK 1', 'Gia đình', '你家有几口人？他们都是谁？', 'Nǐ jiā yǒu jǐ kǒu rén? Tāmen dōu shì shéi?', 'Nhà bạn có mấy người? Họ là ai?', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ai-qa-seed-03', 'HSK 1', 'Học tập & Công việc', '你在哪儿工作？你喜欢学汉语吗？', 'Nǐ zài nǎr gōngzuò? Nǐ xǐhuan xué Hànyǔ ma?', 'Bạn làm việc ở đâu? Bạn có thích học tiếng Trung không?', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ai-qa-seed-04', 'HSK 1', 'Thời gian & Sinh hoạt', '你每天几点起床？晚上几点睡觉？', 'Nǐ měitiān jǐ diǎn qǐchuáng? Wǎnshang jǐ diǎn shuìjiào?', 'Mỗi ngày bạn dậy lúc mấy giờ? Buổi tối mấy giờ ngủ?', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ai-qa-seed-05', 'HSK 2', 'Ăn uống', '你最喜欢吃什么中国菜？为什么？', 'Nǐ zuì xǐhuan chī shénme Zhōngguó cài? Wèishénme?', 'Bạn thích ăn món Trung Quốc nào nhất? Tại sao?', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ai-qa-seed-06', 'HSK 2', 'Cuối tuần', '这个周末你打算去哪儿？跟谁一起去？', 'Zhège zhōumò nǐ dǎsuàn qù nǎr? Gēn shéi yìqǐ qù?', 'Cuối tuần này bạn dự định đi đâu? Đi cùng ai?', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
