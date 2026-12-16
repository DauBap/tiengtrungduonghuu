DO $$
DECLARE
  target_block_id text;
  target_config jsonb;
  candidate_count integer;
  second_section_index integer;
  third_section_index integer;
  updated_count integer;
  final_second_questions jsonb;
  final_third_questions jsonb;
BEGIN
  SELECT count(*)::integer, max(block_row.id)
  INTO candidate_count, target_block_id
  FROM "Course" course_row
  JOIN "Lesson" lesson_row ON lesson_row."courseId" = course_row.id
  JOIN "LearningBlock" block_row
    ON block_row."lessonId" = lesson_row.id
    AND block_row.type = 'WORKBOOK'
  WHERE course_row.code = 'HSK2-3.0'
    AND lesson_row.title = '就要考试了'
    AND block_row.title = 'Sách bài tập HSK2-3.0 - Bài 10';

  IF candidate_count <> 1 THEN
    RAISE EXCEPTION 'Expected one HSK2-3.0 lesson 10 workbook block, found %', candidate_count;
  END IF;

  SELECT config
  INTO target_config
  FROM "LearningBlock"
  WHERE id = target_block_id
  FOR UPDATE;

  -- Imported section IDs and localized labels can vary; preserve their order and validate shape.
  second_section_index := 1;
  third_section_index := 2;

  IF COALESCE(jsonb_array_length(
       target_config #> ARRAY['sections', '0', 'questions']
     ), -1) <> 3
     OR COALESCE(jsonb_array_length(
       target_config #> ARRAY['sections', second_section_index::text, 'questions']
     ), -1) <> 3
     OR COALESCE(jsonb_array_length(
       target_config #> ARRAY['sections', third_section_index::text, 'questions']
     ), -1) <> 4 THEN
    RAISE EXCEPTION 'Unexpected question counts in HSK2-3.0 lesson 10 listening sections';
  END IF;

  UPDATE "LearningBlock"
  SET config = jsonb_set(
        jsonb_set(
          config,
          ARRAY['sections', second_section_index::text, 'questions'],
          (
            SELECT jsonb_agg(
              jsonb_set(
                question_row.item,
                '{number}',
                to_jsonb((question_row.ordinality + 3)::integer),
                true
              )
              ORDER BY question_row.ordinality
            )
            FROM jsonb_array_elements(
              config #> ARRAY['sections', second_section_index::text, 'questions']
            ) WITH ORDINALITY AS question_row(item, ordinality)
          ),
          false
        ),
        ARRAY['sections', third_section_index::text, 'questions'],
        (
          SELECT jsonb_agg(
            jsonb_set(
              question_row.item,
              '{number}',
              to_jsonb((question_row.ordinality + 6)::integer),
              true
            )
            ORDER BY question_row.ordinality
          )
          FROM jsonb_array_elements(
            config #> ARRAY['sections', third_section_index::text, 'questions']
          ) WITH ORDINALITY AS question_row(item, ordinality)
        ),
        false
      ),
      "updatedAt" = CURRENT_TIMESTAMP
  WHERE id = target_block_id;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 1 THEN
    RAISE EXCEPTION 'Could not update HSK2-3.0 lesson 10 workbook question numbers';
  END IF;

  SELECT
    config #> ARRAY['sections', second_section_index::text, 'questions'],
    config #> ARRAY['sections', third_section_index::text, 'questions']
  INTO final_second_questions, final_third_questions
  FROM "LearningBlock"
  WHERE id = target_block_id;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(final_second_questions) WITH ORDINALITY AS question_row(item, ordinality)
    WHERE question_row.item->>'number' IS DISTINCT FROM (question_row.ordinality + 3)::text
  ) OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(final_third_questions) WITH ORDINALITY AS question_row(item, ordinality)
    WHERE question_row.item->>'number' IS DISTINCT FROM (question_row.ordinality + 6)::text
  ) THEN
    RAISE EXCEPTION 'HSK2-3.0 lesson 10 workbook question number verification failed';
  END IF;
END $$;
