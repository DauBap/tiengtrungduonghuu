CREATE TYPE "CourseAssessmentAttemptStatus" AS ENUM (
  'IN_PROGRESS',
  'SUBMITTED',
  'GRADED'
);

CREATE TABLE "CourseAssessmentAttempt" (
  "id" TEXT NOT NULL,
  "assessmentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "attemptNumber" INTEGER NOT NULL DEFAULT 1,
  "status" "CourseAssessmentAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3),
  "questionSnapshot" JSONB NOT NULL,
  "answers" JSONB NOT NULL DEFAULT '{}',
  "totalPoints" DOUBLE PRECISION,
  "earnedPoints" DOUBLE PRECISION,
  "percentage" DOUBLE PRECISION,
  "passed" BOOLEAN,
  "pendingManualCount" INTEGER NOT NULL DEFAULT 0,
  "passScore" INTEGER NOT NULL DEFAULT 50,
  "showScore" BOOLEAN NOT NULL DEFAULT true,
  "showAnswers" BOOLEAN NOT NULL DEFAULT true,
  "showExplanations" BOOLEAN NOT NULL DEFAULT true,
  "autoSubmitOnExpire" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "CourseAssessmentAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CourseAssessmentAttempt_assessmentId_userId_attemptNumber_key"
  ON "CourseAssessmentAttempt"("assessmentId", "userId", "attemptNumber");
CREATE INDEX "CourseAssessmentAttempt_userId_status_idx"
  ON "CourseAssessmentAttempt"("userId", "status");
CREATE INDEX "CourseAssessmentAttempt_assessmentId_userId_idx"
  ON "CourseAssessmentAttempt"("assessmentId", "userId");

ALTER TABLE "CourseAssessmentAttempt"
  ADD CONSTRAINT "CourseAssessmentAttempt_assessmentId_fkey"
  FOREIGN KEY ("assessmentId") REFERENCES "CourseAssessment"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CourseAssessmentAttempt"
  ADD CONSTRAINT "CourseAssessmentAttempt_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
