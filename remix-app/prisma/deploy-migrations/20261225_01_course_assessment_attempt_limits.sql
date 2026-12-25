UPDATE "CourseAssessment"
SET "settings" = jsonb_set(
  CASE
    WHEN jsonb_typeof("settings") = 'object' THEN "settings"
    ELSE '{}'::jsonb
  END,
  '{attempts}',
  jsonb_set(
    CASE
      WHEN jsonb_typeof("settings"->'attempts') = 'object' THEN "settings"->'attempts'
      ELSE '{}'::jsonb
    END,
    '{maxAttempts}',
    '5'::jsonb,
    TRUE
  ),
  TRUE
);
