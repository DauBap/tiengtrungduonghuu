ALTER TABLE "CourseAssessmentAttempt"
  ADD COLUMN "grades" JSONB NOT NULL DEFAULT '{}';
