CREATE TABLE "PhiDaoHighScore" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "hsk" VARCHAR(8) NOT NULL,
  "mode" VARCHAR(8) NOT NULL,
  "score" INTEGER NOT NULL,
  "cpm" INTEGER NOT NULL DEFAULT 0,
  "achievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PhiDaoHighScore_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PhiDaoHighScore_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PhiDaoHighScore_userId_hsk_mode_key"
ON "PhiDaoHighScore"("userId", "hsk", "mode");

CREATE INDEX "PhiDaoHighScore_mode_hsk_score_achievedAt_idx"
ON "PhiDaoHighScore"("mode", "hsk", "score", "achievedAt");
