CREATE TYPE "TranslationSubmissionSource" AS ENUM ('TRANSLATION', 'HSK_PRACTICE');

ALTER TABLE "TranslationSubmission"
ADD COLUMN "source" "TranslationSubmissionSource" NOT NULL DEFAULT 'TRANSLATION';

CREATE INDEX "TranslationSubmission_lessonId_source_status_submittedAt_idx"
ON "TranslationSubmission"("lessonId", "source", "status", "submittedAt");
