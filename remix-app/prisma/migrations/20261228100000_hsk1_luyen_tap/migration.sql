CREATE TABLE "Hsk1PracticeContent" (
  "id" TEXT NOT NULL,
  "content" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Hsk1PracticeContent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Hsk1PracticeProgress" (
  "userId" TEXT NOT NULL,
  "state" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Hsk1PracticeProgress_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "Hsk1PracticeProgress"
ADD CONSTRAINT "Hsk1PracticeProgress_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
