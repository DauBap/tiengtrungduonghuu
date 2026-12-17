ALTER TABLE "Exam"
ADD COLUMN IF NOT EXISTS "order" INTEGER NOT NULL DEFAULT 0;

WITH course_exam_order AS (
  SELECT
    e."id",
    GREATEST(
      COALESCE((SELECT MAX(l."order") FROM "Lesson" l WHERE l."courseId" = e."courseId"), 0),
      COALESCE((SELECT MAX(r."order") FROM "CourseReviewSet" r WHERE r."courseId" = e."courseId"), 0)
    ) + ROW_NUMBER() OVER (PARTITION BY e."courseId" ORDER BY e."createdAt", e."id") AS "order"
  FROM "Exam" e
  WHERE e."courseId" IS NOT NULL
)
UPDATE "Exam" e
SET "order" = course_exam_order."order"
FROM course_exam_order
WHERE e."id" = course_exam_order."id";

CREATE INDEX IF NOT EXISTS "Exam_courseId_order_idx" ON "Exam"("courseId", "order");
