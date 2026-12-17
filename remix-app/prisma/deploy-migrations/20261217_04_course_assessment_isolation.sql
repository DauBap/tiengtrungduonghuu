DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Exam" e
    JOIN "ExamVersion" v ON v."examId" = e."id"
    JOIN "ExamAttempt" a ON a."examVersionId" = v."id"
    WHERE e."isCourseAssessment" = true
  ) THEN
    RAISE EXCEPTION 'Course assessments with student attempts must be archived before separation.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "Question"
    WHERE "type"::text IN ('ORDERING', 'TRANSLATION_ZH_VI', 'TRANSLATION_VI_ZH', 'PINYIN_FILL', 'ESSAY')
  ) THEN
    RAISE EXCEPTION 'Standalone assessment question types were saved in the shared question bank.';
  END IF;
END $$;

CREATE TYPE "CourseAssessmentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "CourseAssessmentQuestionType" AS ENUM (
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'LISTENING',
  'ORDERING',
  'TRANSLATION_ZH_VI',
  'TRANSLATION_VI_ZH',
  'PINYIN_FILL',
  'ESSAY'
);

CREATE TABLE "CourseAssessment" (
  "id" TEXT NOT NULL,
  "courseId" TEXT NOT NULL,
  "createdById" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" "CourseAssessmentStatus" NOT NULL DEFAULT 'DRAFT',
  "order" INTEGER NOT NULL DEFAULT 0,
  "settings" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CourseAssessment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CourseAssessmentSection" (
  "id" TEXT NOT NULL,
  "assessmentId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "stimulus" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "CourseAssessmentSection_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CourseAssessmentQuestion" (
  "id" TEXT NOT NULL,
  "sectionId" TEXT NOT NULL,
  "type" "CourseAssessmentQuestionType" NOT NULL,
  "prompt" TEXT NOT NULL,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "explanation" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  "points" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "required" BOOLEAN NOT NULL DEFAULT true,
  "settings" JSONB NOT NULL DEFAULT '{}',
  CONSTRAINT "CourseAssessmentQuestion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CourseAssessment_courseId_order_idx" ON "CourseAssessment"("courseId", "order");
CREATE INDEX "CourseAssessmentSection_assessmentId_order_idx" ON "CourseAssessmentSection"("assessmentId", "order");
CREATE INDEX "CourseAssessmentQuestion_sectionId_order_idx" ON "CourseAssessmentQuestion"("sectionId", "order");

ALTER TABLE "CourseAssessment"
  ADD CONSTRAINT "CourseAssessment_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseAssessment"
  ADD CONSTRAINT "CourseAssessment_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CourseAssessmentSection"
  ADD CONSTRAINT "CourseAssessmentSection_assessmentId_fkey"
  FOREIGN KEY ("assessmentId") REFERENCES "CourseAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseAssessmentQuestion"
  ADD CONSTRAINT "CourseAssessmentQuestion_sectionId_fkey"
  FOREIGN KEY ("sectionId") REFERENCES "CourseAssessmentSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "CourseAssessment" (
  "id", "courseId", "createdById", "title", "description", "status",
  "order", "settings", "createdAt", "updatedAt"
)
SELECT
  e."id", e."courseId", e."createdById", e."title", e."description",
  e."status"::text::"CourseAssessmentStatus", e."order",
  COALESCE(v."settings", '{}'::jsonb), e."createdAt", e."updatedAt"
FROM "Exam" e
LEFT JOIN LATERAL (
  SELECT ev."settings"
  FROM "ExamVersion" ev
  WHERE ev."examId" = e."id"
  ORDER BY ev."version" DESC
  LIMIT 1
) v ON true
WHERE e."isCourseAssessment" = true;

WITH selected_versions AS (
  SELECT DISTINCT ON (e."id") e."id" AS "examId", v."id" AS "versionId"
  FROM "Exam" e
  JOIN "ExamVersion" v ON v."examId" = e."id"
  WHERE e."isCourseAssessment" = true
  ORDER BY e."id", v."version" DESC
)
INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order")
SELECT s."id", e."id", s."title", s."description", s."stimulus", s."order"
FROM selected_versions sv
JOIN "Exam" e ON e."id" = sv."examId"
JOIN "ExamSection" s ON s."examVersionId" = sv."versionId";

WITH selected_versions AS (
  SELECT DISTINCT ON (e."id") e."id" AS "examId", v."id" AS "versionId"
  FROM "Exam" e
  JOIN "ExamVersion" v ON v."examId" = e."id"
  WHERE e."isCourseAssessment" = true
  ORDER BY e."id", v."version" DESC
)
INSERT INTO "CourseAssessmentQuestion" (
  "id", "sectionId", "type", "prompt", "payload", "explanation",
  "order", "points", "required", "settings"
)
SELECT
  eq."id", eq."sectionId", q."type"::text::"CourseAssessmentQuestionType",
  q."prompt",
  (CASE WHEN jsonb_typeof(q."payload") = 'object' THEN q."payload" ELSE '{}'::jsonb END)
    || jsonb_build_object(
      'options',
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', o."id",
            'content', o."content",
            'isCorrect', o."isCorrect",
            'order', o."order"
          ) ORDER BY o."order"
        )
        FROM "QuestionOption" o
        WHERE o."questionId" = q."id"
      ), '[]'::jsonb)
    ),
  q."explanation", eq."order", eq."points", eq."required", eq."settings"
FROM selected_versions sv
JOIN "ExamQuestion" eq ON eq."examVersionId" = sv."versionId"
JOIN "Question" q ON q."id" = eq."questionId"
JOIN "ExamSection" s ON s."id" = eq."sectionId";

DELETE FROM "Exam" WHERE "isCourseAssessment" = true;

DROP INDEX "Exam_isCourseAssessment_updatedAt_idx";
ALTER TABLE "Exam" DROP COLUMN "isCourseAssessment";
ALTER TABLE "ExamSection" DROP COLUMN "stimulus";

ALTER TYPE "QuestionType" RENAME TO "QuestionType_legacy";
CREATE TYPE "QuestionType" AS ENUM ('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'LISTENING');
ALTER TABLE "Question"
  ALTER COLUMN "type" TYPE "QuestionType"
  USING "type"::text::"QuestionType";
DROP TYPE "QuestionType_legacy";
