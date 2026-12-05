DO $$
DECLARE
  target_block_id text;
  target_section_index integer;
  target_question_index integer;
  option_a_id text;
  option_b_id text;
  option_c_id text;
  candidate_count integer;
  final_question jsonb;
  updated_count integer;
BEGIN
  SELECT
    count(*)::integer,
    max(block_row.id),
    max((section_row.ordinality - 1)::integer),
    max((question_row.ordinality - 1)::integer),
    max(option_ids.option_a_id),
    max(option_ids.option_b_id),
    max(option_ids.option_c_id)
  INTO
    candidate_count,
    target_block_id,
    target_section_index,
    target_question_index,
    option_a_id,
    option_b_id,
    option_c_id
  FROM "Course" course_row
  JOIN "Lesson" lesson_row ON lesson_row."courseId" = course_row.id
  JOIN "LearningBlock" block_row
    ON block_row."lessonId" = lesson_row.id
    AND block_row.type = 'WORKBOOK'
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(block_row.config->'sections', '[]'::jsonb))
    WITH ORDINALITY AS section_row(item, ordinality)
  CROSS JOIN LATERAL jsonb_array_elements(COALESCE(section_row.item->'questions', '[]'::jsonb))
    WITH ORDINALITY AS question_row(item, ordinality)
  CROSS JOIN LATERAL (
    SELECT
      max(option_row.item->>'id') FILTER (WHERE option_row.item->>'label' = 'A') AS option_a_id,
      max(option_row.item->>'id') FILTER (WHERE option_row.item->>'label' = 'B') AS option_b_id,
      max(option_row.item->>'id') FILTER (WHERE option_row.item->>'label' = 'C') AS option_c_id
    FROM jsonb_array_elements(COALESCE(question_row.item->'options', '[]'::jsonb))
      AS option_row(item)
  ) AS option_ids
  WHERE course_row.code = 'HSK1-3.0'
    AND lesson_row."order" = 13
    AND question_row.item->>'number' = '9';

  IF candidate_count <> 1 THEN
    RAISE EXCEPTION 'Expected one HSK1-3.0 lesson 13 workbook question 9, found %', candidate_count;
  END IF;

  IF option_a_id IS NULL OR option_b_id IS NULL OR option_c_id IS NULL THEN
    RAISE EXCEPTION 'Workbook question 9 is missing one or more answer option IDs';
  END IF;

  UPDATE "LearningBlock"
  SET config = jsonb_set(
        jsonb_set(
          config,
          ARRAY[
            'sections',
            target_section_index::text,
            'questions',
            target_question_index::text,
            'options'
          ],
          jsonb_build_array(
            jsonb_build_object('id', option_a_id, 'label', 'A', 'text', '问问题', 'pinyin', 'wèn wèntí'),
            jsonb_build_object('id', option_b_id, 'label', 'B', 'text', '找人玩', 'pinyin', 'zhǎo rén wán'),
            jsonb_build_object('id', option_c_id, 'label', 'C', 'text', '看医生', 'pinyin', 'kàn yīshēng')
          ),
          false
        ),
        ARRAY[
          'sections',
          target_section_index::text,
          'questions',
          target_question_index::text,
          'correctAnswer'
        ],
        to_jsonb(option_a_id),
        false
      ),
      "updatedAt" = CURRENT_TIMESTAMP
  WHERE id = target_block_id;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 1 THEN
    RAISE EXCEPTION 'Could not update HSK1-3.0 lesson 13 workbook question 9';
  END IF;

  SELECT config #> ARRAY[
    'sections',
    target_section_index::text,
    'questions',
    target_question_index::text
  ]
  INTO final_question
  FROM "LearningBlock"
  WHERE id = target_block_id;

  IF final_question->>'correctAnswer' IS DISTINCT FROM option_a_id
     OR final_question->'options'->0->>'text' IS DISTINCT FROM '问问题'
     OR final_question->'options'->1->>'text' IS DISTINCT FROM '找人玩'
     OR final_question->'options'->2->>'text' IS DISTINCT FROM '看医生' THEN
    RAISE EXCEPTION 'Workbook question 9 answer verification failed';
  END IF;
END $$;
