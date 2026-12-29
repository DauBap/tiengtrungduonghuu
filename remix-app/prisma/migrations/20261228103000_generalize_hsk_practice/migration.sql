ALTER TABLE "Hsk1PracticeProgress"
ADD COLUMN "courseCode" TEXT NOT NULL DEFAULT 'HSK1-3.0';

ALTER TABLE "Hsk1PracticeProgress"
ALTER COLUMN "courseCode" DROP DEFAULT;

ALTER TABLE "Hsk1PracticeProgress"
DROP CONSTRAINT "Hsk1PracticeProgress_pkey";

ALTER TABLE "Hsk1PracticeProgress"
ADD CONSTRAINT "Hsk1PracticeProgress_pkey" PRIMARY KEY ("userId", "courseCode");
