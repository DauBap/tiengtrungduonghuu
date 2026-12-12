CREATE TABLE IF NOT EXISTS "AiPracticeDailyUsage" (
  "userId" TEXT NOT NULL,
  "usageDate" DATE NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AiPracticeDailyUsage_pkey" PRIMARY KEY ("userId", "usageDate"),
  CONSTRAINT "AiPracticeDailyUsage_count_check" CHECK ("count" >= 0 AND "count" <= 2)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'AiPracticeDailyUsage_count_check'
      AND conrelid = 'public."AiPracticeDailyUsage"'::regclass
  ) THEN
    ALTER TABLE "AiPracticeDailyUsage"
    ADD CONSTRAINT "AiPracticeDailyUsage_count_check"
    CHECK ("count" >= 0 AND "count" <= 2);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'AiPracticeDailyUsage_userId_fkey'
      AND conrelid = 'public."AiPracticeDailyUsage"'::regclass
  ) THEN
    ALTER TABLE "AiPracticeDailyUsage"
    ADD CONSTRAINT "AiPracticeDailyUsage_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
