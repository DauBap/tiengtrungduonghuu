CREATE TYPE "HskPracticeQuestionType" AS ENUM ('MC', 'SEL', 'ORD', 'QA', 'NGHE');

CREATE TABLE "HskPracticeCourse" (
  "courseCode" TEXT NOT NULL,
  "pinyin" JSONB NOT NULL,
  CONSTRAINT "HskPracticeCourse_pkey" PRIMARY KEY ("courseCode")
);

CREATE TABLE "HskPracticeLesson" (
  "id" TEXT NOT NULL,
  "courseCode" TEXT NOT NULL,
  "lessonIndex" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "translation" TEXT NOT NULL,
  "vocabulary" JSONB NOT NULL,
  CONSTRAINT "HskPracticeLesson_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HskPracticeSection" (
  "id" TEXT NOT NULL,
  "lessonId" TEXT NOT NULL,
  "type" "HskPracticeQuestionType" NOT NULL,
  "title" TEXT NOT NULL,
  "order" INTEGER NOT NULL,
  "settings" JSONB NOT NULL,
  CONSTRAINT "HskPracticeSection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HskPracticeQuestion" (
  "id" TEXT NOT NULL,
  "sectionId" TEXT NOT NULL,
  "type" "HskPracticeQuestionType" NOT NULL,
  "order" INTEGER NOT NULL,
  "content" JSONB NOT NULL,
  CONSTRAINT "HskPracticeQuestion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "HskPracticeLesson_courseCode_lessonIndex_key"
ON "HskPracticeLesson"("courseCode", "lessonIndex");

CREATE UNIQUE INDEX "HskPracticeSection_lessonId_order_key"
ON "HskPracticeSection"("lessonId", "order");

CREATE UNIQUE INDEX "HskPracticeQuestion_sectionId_order_key"
ON "HskPracticeQuestion"("sectionId", "order");

ALTER TABLE "HskPracticeLesson"
ADD CONSTRAINT "HskPracticeLesson_courseCode_fkey"
FOREIGN KEY ("courseCode") REFERENCES "HskPracticeCourse"("courseCode")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "HskPracticeSection"
ADD CONSTRAINT "HskPracticeSection_lessonId_fkey"
FOREIGN KEY ("lessonId") REFERENCES "HskPracticeLesson"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "HskPracticeQuestion"
ADD CONSTRAINT "HskPracticeQuestion_sectionId_fkey"
FOREIGN KEY ("sectionId") REFERENCES "HskPracticeSection"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
