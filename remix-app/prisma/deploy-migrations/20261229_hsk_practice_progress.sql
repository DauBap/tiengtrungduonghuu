CREATE TABLE IF NOT EXISTS "Hsk1PracticeContent" (
  "id" TEXT NOT NULL,
  "content" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Hsk1PracticeContent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Hsk1PracticeProgress" (
  "userId" TEXT NOT NULL,
  "courseCode" TEXT NOT NULL,
  "state" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Hsk1PracticeProgress_pkey" PRIMARY KEY ("userId", "courseCode")
);

ALTER TABLE "Hsk1PracticeProgress"
ADD COLUMN IF NOT EXISTS "courseCode" TEXT NOT NULL DEFAULT 'HSK1-3.0';

ALTER TABLE "Hsk1PracticeProgress"
ALTER COLUMN "courseCode" DROP DEFAULT;

ALTER TABLE "Hsk1PracticeProgress"
DROP CONSTRAINT IF EXISTS "Hsk1PracticeProgress_pkey";

ALTER TABLE "Hsk1PracticeProgress"
ADD CONSTRAINT "Hsk1PracticeProgress_pkey" PRIMARY KEY ("userId", "courseCode");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'Hsk1PracticeProgress_userId_fkey'
      AND conrelid = '"Hsk1PracticeProgress"'::regclass
  ) THEN
    ALTER TABLE "Hsk1PracticeProgress"
    ADD CONSTRAINT "Hsk1PracticeProgress_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;
