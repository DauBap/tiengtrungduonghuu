DO $$
DECLARE
  target_block_id text;
  target_section_index integer;
  target_question_index integer;
  correct_answer_id text;
  incorrect_answer_id text;
  current_answer_id text;
  candidate_count integer;
  final_answer_id text;
  updated_count integer;
BEGIN
  SELECT
    count(*)::integer,
    max(b.id),
    max((section.ordinality - 1)::integer),
    max((question.ordinality - 1)::integer),
    max(option_a.option->>'id'),
    max(option_b.option->>'id'),
    max(question.item->>'correctAnswer')
  INTO
    candidate_count,
    target_block_id,
    target_section_index,
    target_question_index,
    correct_answer_id,
    incorrect_answer_id,
    current_answer_id
  FROM "Course" c
  JOIN "Lesson" l ON l."courseId" = c.id
  JOIN "LearningBlock" b ON b."lessonId" = l.id AND b.type = 'WORKBOOK'
  CROSS JOIN LATERAL jsonb_array_elements(b.config->'sections')
    WITH ORDINALITY AS section(item, ordinality)
  CROSS JOIN LATERAL jsonb_array_elements(section.item->'questions')
    WITH ORDINALITY AS question(item, ordinality)
  JOIN LATERAL jsonb_array_elements(question.item->'options') AS option_a(option)
    ON option_a.option->>'label' = 'A' AND option_a.option->>'text' = '问问题'
  JOIN LATERAL jsonb_array_elements(question.item->'options') AS option_b(option)
    ON option_b.option->>'label' = 'B' AND option_b.option->>'text' = '找人玩'
  WHERE c.code = 'HSK1-3.0'
    AND l."order" = 13
    AND question.item->>'number' = '9';

  IF candidate_count <> 1 THEN
    RAISE EXCEPTION 'Expected one HSK1-3.0 lesson 13 workbook question 9 with the expected options, found %', candidate_count;
  END IF;

  IF current_answer_id IS DISTINCT FROM correct_answer_id
     AND current_answer_id IS DISTINCT FROM incorrect_answer_id THEN
    RAISE EXCEPTION 'Unexpected current answer for HSK1-3.0 lesson 13 workbook question 9';
  END IF;

  IF current_answer_id = incorrect_answer_id THEN
    UPDATE "LearningBlock"
    SET config = jsonb_set(
          config,
          ARRAY[
            'sections',
            target_section_index::text,
            'questions',
            target_question_index::text,
            'correctAnswer'
          ],
          to_jsonb(correct_answer_id),
          false
        ),
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = target_block_id;

    GET DIAGNOSTICS updated_count = ROW_COUNT;
    IF updated_count <> 1 THEN
      RAISE EXCEPTION 'Could not update HSK1-3.0 lesson 13 workbook question 9';
    END IF;
  END IF;

  SELECT config #>> ARRAY[
    'sections',
    target_section_index::text,
    'questions',
    target_question_index::text,
    'correctAnswer'
  ]
  INTO final_answer_id
  FROM "LearningBlock"
  WHERE id = target_block_id;

  IF final_answer_id IS DISTINCT FROM correct_answer_id THEN
    RAISE EXCEPTION 'Workbook question 9 answer verification failed';
  END IF;
END $$;
