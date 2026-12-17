ALTER TABLE "Exam"
ADD COLUMN "isCourseAssessment" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Exam"
SET "isCourseAssessment" = true
WHERE "courseId" IS NOT NULL
  AND "lessonId" IS NULL
  AND "code" ~ '-EXAM-[A-F0-9]{12}$';

CREATE INDEX "Exam_isCourseAssessment_updatedAt_idx"
ON "Exam"("isCourseAssessment", "updatedAt");
