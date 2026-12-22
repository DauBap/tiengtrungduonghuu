DO $seed$
DECLARE
  v_course_id TEXT;
  v_course_count INTEGER;
  v_order INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER, MIN("id")
  INTO v_course_count, v_course_id
  FROM "Course"
  WHERE "code" = 'HSK1-3.0';

  IF v_course_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one HSK1-3.0 course, found %', v_course_count;
  END IF;

  LOCK TABLE "Lesson", "CourseReviewSet", "CourseAssessment" IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (
    SELECT 1
    FROM "CourseAssessment"
    WHERE "id" IN (
      'hsk1stage1assessment20261222',
      'hsk1stage2assessment20261222',
      'hsk1stage3assessment20261222',
      'hsk1reviewassessment20261222'
    )
       OR (
         "courseId" = v_course_id
         AND "title" IN (
           'Đề kiểm tra HSK 1 – Chặng 1 (Bài 1–5)',
           'Đề kiểm tra HSK 1 – Chặng 2 (Bài 6–10)',
           'Đề kiểm tra HSK 1 – Chặng 3 (Bài 11–15)',
           'Đề ôn tập HSK 1 (3.0) – Tổng hợp bài 1–15'
         )
       )
  ) THEN
    RAISE EXCEPTION 'An HSK 1 assessment already exists; refusing to duplicate the import';
  END IF;

  SELECT GREATEST(
    COALESCE((SELECT MAX("order") FROM "Lesson" WHERE "courseId" = v_course_id), 0),
    COALESCE((SELECT MAX("order") FROM "CourseReviewSet" WHERE "courseId" = v_course_id), 0),
    COALESCE((SELECT MAX("order") FROM "CourseAssessment" WHERE "courseId" = v_course_id), 0)
  ) + 1
  INTO v_order;

  INSERT INTO "CourseAssessment" (
    "id", "courseId", "createdById", "title", "description", "status",
    "order", "settings", "createdAt", "updatedAt"
  )
  VALUES
    (
      'hsk1stage1assessment20261222', v_course_id, NULL,
      'Đề kiểm tra HSK 1 – Chặng 1 (Bài 1–5)',
      '50 câu · 60 phút. Phạm vi: bài 1–5 Giáo trình New HSK 1. Trắc nghiệm, sắp xếp câu, dịch câu, đọc hiểu, điền chữ Hán theo phiên âm và viết đoạn văn.',
      'PUBLISHED', v_order,
      '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
      CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    ),
    (
      'hsk1stage2assessment20261222', v_course_id, NULL,
      'Đề kiểm tra HSK 1 – Chặng 2 (Bài 6–10)',
      '50 câu · 60 phút. Phạm vi: bài 6–10 Giáo trình New HSK 1, dùng thêm từ bài 1–5. Trắc nghiệm, sắp xếp câu, dịch câu, đọc hiểu, điền chữ Hán theo phiên âm và viết đoạn văn.',
      'PUBLISHED', v_order + 1,
      '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
      CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    ),
    (
      'hsk1stage3assessment20261222', v_course_id, NULL,
      'Đề kiểm tra HSK 1 – Chặng 3 (Bài 11–15)',
      '50 câu · 60 phút. Phạm vi: bài 11–15 Giáo trình New HSK 1, dùng thêm từ bài 1–10. Trắc nghiệm, sắp xếp câu, dịch câu, đọc hiểu, điền chữ Hán theo phiên âm và viết đoạn văn.',
      'PUBLISHED', v_order + 2,
      '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
      CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    ),
    (
      'hsk1reviewassessment20261222', v_course_id, NULL,
      'Đề ôn tập HSK 1 (3.0) – Tổng hợp bài 1–15',
      '90 câu · 120 phút. Tổng hợp từ vựng và ngữ pháp trong 15 bài Giáo trình New HSK 1 (3.0); không dùng từ có dấu ★ trong sách.',
      'PUBLISHED', v_order + 3,
      '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":120,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
      CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk1c1s01', 'hsk1stage1assessment20261222', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk1c1s02', 'hsk1stage1assessment20261222', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk1c1s03', 'hsk1stage1assessment20261222', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk1c1s04', 'hsk1stage1assessment20261222', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk1c1s05', 'hsk1stage1assessment20261222', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$大家好！我叫李文，是中国人。我今年二十岁，是学生。我家有四口人：爸爸、妈妈、姐姐和我。我爸爸是老师，他工作很忙。我妈妈会做饭，我很喜欢她做的面条儿。我姐姐有一个儿子，今年三岁。今天星期天，我爸爸休息。

Pinyin:
Dàjiā hǎo! Wǒ jiào Lǐ Wén, shì Zhōngguó rén. Wǒ jīnnián èrshí suì, shì xuéshēng. Wǒ jiā yǒu sì kǒu rén: bàba, māma, jiějie hé wǒ. Wǒ bàba shì lǎoshī, tā gōngzuò hěn máng. Wǒ māma huì zuò fàn, wǒ hěn xǐhuan tā zuò de miàntiáor. Wǒ jiějie yǒu yí ge érzi, jīnnián sān suì. Jīntiān Xīngqītiān, wǒ bàba xiūxi.$stimulus$, 5),
  ('hsk1c1s06', 'hsk1stage1assessment20261222', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk1c1s07', 'hsk1stage1assessment20261222', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7),
  ('hsk1c2s01', 'hsk1stage2assessment20261222', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk1c2s02', 'hsk1stage2assessment20261222', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk1c2s03', 'hsk1stage2assessment20261222', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk1c2s04', 'hsk1stage2assessment20261222', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk1c2s05', 'hsk1stage2assessment20261222', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$今天是星期六，我不上课。早上九点，我和朋友一起去超市买东西。超市在学校外边。我想买一些水果和牛奶。这儿的苹果很便宜，一块五一个。我朋友想买衣服，那件衣服非常漂亮，也很贵，三百块。下午三点，我们去电影院看电影。晚上六点，我们在西安饭店吃晚饭。

Pinyin:
Jīntiān shì xīngqīliù, wǒ bú shàngkè. Zǎoshang jiǔ diǎn, wǒ hé péngyou yìqǐ qù chāoshì mǎi dōngxi. Chāoshì zài xuéxiào wàibian. Wǒ xiǎng mǎi yìxiē shuǐguǒ hé niúnǎi. Zhèr de píngguǒ hěn piányi, yí kuài wǔ yí ge. Wǒ péngyou xiǎng mǎi yīfu, nà jiàn yīfu fēicháng piàoliang, yě hěn guì, sānbǎi kuài. Xiàwǔ sān diǎn, wǒmen qù diànyǐngyuàn kàn diànyǐng. Wǎnshang liù diǎn, wǒmen zài Xī'ān Fàndiàn chī wǎnfàn.$stimulus$, 5),
  ('hsk1c2s06', 'hsk1stage2assessment20261222', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk1c2s07', 'hsk1stage2assessment20261222', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7),
  ('hsk1c3s01', 'hsk1stage3assessment20261222', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk1c3s02', 'hsk1stage3assessment20261222', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk1c3s03', 'hsk1stage3assessment20261222', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk1c3s04', 'hsk1stage3assessment20261222', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk1c3s05', 'hsk1stage3assessment20261222', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$我叫李文，是大学生，我在北京读大学。我的家人都在西安。明天我要坐飞机回家，飞机下午三点到西安。妈妈说，西安这几天很冷，昨天还下雪了。我爸爸喜欢喝茶，我要买一些茶；我妈妈喜欢看书，我要买一本书。我太想他们了！

Pinyin:
Wǒ jiào Lǐ Wén, shì dàxuéshēng, wǒ zài Běijīng dú dàxué. Wǒ de jiārén dōu zài Xī'ān. Míngtiān wǒ yào zuò fēijī huí jiā, fēijī xiàwǔ sān diǎn dào Xī'ān. Māma shuō, Xī'ān zhè jǐ tiān hěn lěng, zuótiān hái xià xuě le. Wǒ bàba xǐhuan hē chá, wǒ yào mǎi yìxiē chá; wǒ māma xǐhuan kàn shū, wǒ yào mǎi yì běn shū. Wǒ tài xiǎng tāmen le!$stimulus$, 5),
  ('hsk1c3s06', 'hsk1stage3assessment20261222', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk1c3s07', 'hsk1stage3assessment20261222', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7),
  ('hsk1reviews01', 'hsk1reviewassessment20261222', 'Phần 1: Trắc nghiệm khách quan', 'Câu 1–38 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk1reviews02', 'hsk1reviewassessment20261222', 'Phần 2: Sắp xếp câu', 'Câu 39–50 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk1reviews03', 'hsk1reviewassessment20261222', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 51–60 · Giáo viên chấm.', NULL, 3),
  ('hsk1reviews04', 'hsk1reviewassessment20261222', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 61–70 · Giáo viên chấm.', NULL, 4),
  ('hsk1reviews05', 'hsk1reviewassessment20261222', 'Phần 5: Đọc hiểu', 'Câu 71–82 · Đọc hai ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$我叫大卫，是法国人，今年二十岁。我现在在北京读大学，我是大学生。我住在学校里。我有很多中国朋友，他们都很好。我早上八点上课，中午十二点在学校吃午饭，下午四点下课。晚上我在房间里学习汉语。我会说汉语，还会写一些汉字。我很喜欢北京！

Pinyin:
Wǒ jiào Dàwèi, shì Fǎguó rén, jīnnián èrshí suì. Wǒ xiànzài zài Běijīng dú dàxué, wǒ shì dàxuéshēng. Wǒ zhù zài xuéxiào li. Wǒ yǒu hěn duō Zhōngguó péngyou, tāmen dōu hěn hǎo. Wǒ zǎoshang bā diǎn shàngkè, zhōngwǔ shí'èr diǎn zài xuéxiào chī wǔfàn, xiàwǔ sì diǎn xiàkè. Wǎnshang wǒ zài fángjiān li xuéxí Hànyǔ. Wǒ huì shuō Hànyǔ, hái huì xiě yìxiē Hànzì. Wǒ hěn xǐhuan Běijīng!

昨天是星期六，我和妈妈一起去商店买东西。我们坐出租车去商店。商店里的东西很多，也很便宜。妈妈买了两件衣服，一件是她的，一件是我的。我买了一个杯子，五十块钱。中午我们在西安饭店吃了饺子，饺子真好吃！下午下雨了，天气有点儿冷，我们三点回家了。

Pinyin:
Zuótiān shì xīngqīliù, wǒ hé māma yìqǐ qù shāngdiàn mǎi dōngxi. Wǒmen zuò chūzūchē qù shāngdiàn. Shāngdiàn li de dōngxi hěn duō, yě hěn piányi. Māma mǎile liǎng jiàn yīfu, yí jiàn shì tā de, yí jiàn shì wǒ de. Wǒ mǎile yí ge bēizi, wǔshí kuài qián. Zhōngwǔ wǒmen zài Xī'ān Fàndiàn chīle jiǎozi, jiǎozi zhēn hǎochī! Xiàwǔ xià yǔ le, tiānqì yǒudiǎnr lěng, wǒmen sān diǎn huí jiā le.$stimulus$, 5),
  ('hsk1reviews06', 'hsk1reviewassessment20261222', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 83–89 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk1reviews07', 'hsk1reviewassessment20261222', 'Phần 7: Viết đoạn văn', 'Câu 90 · Bài viết được giáo viên chấm.', NULL, 7);

INSERT INTO "CourseAssessmentQuestion" (
  "id", "sectionId", "type", "prompt", "payload", "explanation",
  "order", "points", "required", "settings"
)
SELECT
  question.id,
  question.section_id,
  question.question_type::"CourseAssessmentQuestionType",
  question.prompt,
  question.payload,
  NULL,
  question.question_order,
  question.points,
  TRUE,
  '{}'::jsonb
FROM jsonb_to_recordset($questions$[
  {"id":"hsk1c1q001","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “谢谢” là:","payload":{"options":[{"order":0,"content":"A. xiéxie","isCorrect":false},{"order":1,"content":"B. xièxiè","isCorrect":false},{"order":2,"content":"C. shièxie","isCorrect":false},{"order":3,"content":"D. xièxie","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk1c1q002","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “名字” là:","payload":{"options":[{"order":0,"content":"A. míngzì","isCorrect":false},{"order":1,"content":"B. míngzi","isCorrect":true},{"order":2,"content":"C. mínzi","isCorrect":false},{"order":3,"content":"D. míngchi","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk1c1q003","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Nghĩa của từ “老师” (lǎoshī) là:","payload":{"options":[{"order":0,"content":"A. Học sinh","isCorrect":false},{"order":1,"content":"B. Bạn học","isCorrect":false},{"order":2,"content":"C. Giáo viên","isCorrect":true},{"order":3,"content":"D. Bác sĩ","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk1c1q004","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “con gái”?","payload":{"options":[{"order":0,"content":"A. 儿子 (érzi)","isCorrect":false},{"order":1,"content":"B. 妹妹 (mèimei)","isCorrect":false},{"order":2,"content":"C. 姐姐 (jiějie)","isCorrect":false},{"order":3,"content":"D. 女儿 (nǚ'ér)","isCorrect":true}]},"question_order":4,"points":1},
  {"id":"hsk1c1q005","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. A: 谢谢你！(Xièxie nǐ!)  B: ____","payload":{"options":[{"order":0,"content":"A. 对不起 (duìbuqǐ)","isCorrect":false},{"order":1,"content":"B. 再见 (zàijiàn)","isCorrect":false},{"order":2,"content":"C. 不客气 (bú kèqi)","isCorrect":true},{"order":3,"content":"D. 没关系 (méi guānxi)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk1c1q006","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. A: 对不起！(Duìbuqǐ!)  B: ____","payload":{"options":[{"order":0,"content":"A. 谢谢 (xièxie)","isCorrect":false},{"order":1,"content":"B. 没关系 (méi guānxi)","isCorrect":true},{"order":2,"content":"C. 你好 (nǐ hǎo)","isCorrect":false},{"order":3,"content":"D. 再见 (zàijiàn)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk1c1q007","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 你叫___名字？\nNǐ jiào ___ míngzi?","payload":{"options":[{"order":0,"content":"A. 谁 (shéi)","isCorrect":false},{"order":1,"content":"B. 哪 (nǎ)","isCorrect":false},{"order":2,"content":"C. 几 (jǐ)","isCorrect":false},{"order":3,"content":"D. 什么 (shénme)","isCorrect":true}]},"question_order":7,"points":1},
  {"id":"hsk1c1q008","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. 她是___国人？\nTā shì ___ guó rén?","payload":{"options":[{"order":0,"content":"A. 什么 (shénme)","isCorrect":false},{"order":1,"content":"B. 哪 (nǎ)","isCorrect":true},{"order":2,"content":"C. 谁 (shéi)","isCorrect":false},{"order":3,"content":"D. 多少 (duōshao)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk1c1q009","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 你是中国人___？\nNǐ shì Zhōngguó rén ___?","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":true},{"order":1,"content":"B. 呢 (ne)","isCorrect":false},{"order":2,"content":"C. 的 (de)","isCorrect":false},{"order":3,"content":"D. 也 (yě)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk1c1q010","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 我是老师，你___？\nWǒ shì lǎoshī, nǐ ___?","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 的 (de)","isCorrect":false},{"order":2,"content":"C. 呢 (ne)","isCorrect":true},{"order":3,"content":"D. 是 (shì)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk1c1q011","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 这是我___电脑。\nZhè shì wǒ ___ diànnǎo.","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 呢 (ne)","isCorrect":false},{"order":2,"content":"C. 也 (yě)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":true}]},"question_order":11,"points":1},
  {"id":"hsk1c1q012","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 我有两___孩子。\nWǒ yǒu liǎng ___ háizi.","payload":{"options":[{"order":0,"content":"A. 口 (kǒu)","isCorrect":false},{"order":1,"content":"B. 岁 (suì)","isCorrect":false},{"order":2,"content":"C. 号 (hào)","isCorrect":false},{"order":3,"content":"D. 个 (gè)","isCorrect":true}]},"question_order":12,"points":1},
  {"id":"hsk1c1q013","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 你家有几___人？\nNǐ jiā yǒu jǐ ___ rén?","payload":{"options":[{"order":0,"content":"A. 个 (gè)","isCorrect":false},{"order":1,"content":"B. 口 (kǒu)","isCorrect":true},{"order":2,"content":"C. 岁 (suì)","isCorrect":false},{"order":3,"content":"D. 月 (yuè)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk1c1q014","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 我儿子今年七___。\nWǒ érzi jīnnián qī ___.","payload":{"options":[{"order":0,"content":"A. 岁 (suì)","isCorrect":true},{"order":1,"content":"B. 号 (hào)","isCorrect":false},{"order":2,"content":"C. 月 (yuè)","isCorrect":false},{"order":3,"content":"D. 个 (gè)","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk1c1q015","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. Số “102” đọc là:","payload":{"options":[{"order":0,"content":"A. 一百零二 (yìbǎi líng èr)","isCorrect":true},{"order":1,"content":"B. 一百二 (yìbǎi èr)","isCorrect":false},{"order":2,"content":"C. 一零二 (yī líng èr)","isCorrect":false},{"order":3,"content":"D. 一百二十 (yìbǎi èrshí)","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk1c1q016","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 今天几月几___？\nJīntiān jǐ yuè jǐ ___?","payload":{"options":[{"order":0,"content":"A. 岁 (suì)","isCorrect":false},{"order":1,"content":"B. 个 (gè)","isCorrect":false},{"order":2,"content":"C. 号 (hào)","isCorrect":true},{"order":3,"content":"D. 口 (kǒu)","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk1c1q017","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 今天星期___？\nJīntiān xīngqī ___?","payload":{"options":[{"order":0,"content":"A. 几 (jǐ)","isCorrect":true},{"order":1,"content":"B. 什么 (shénme)","isCorrect":false},{"order":2,"content":"C. 多少 (duōshao)","isCorrect":false},{"order":3,"content":"D. 哪 (nǎ)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk1c1q018","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 我妈妈___做饭。\nWǒ māma ___ zuò fàn.","payload":{"options":[{"order":0,"content":"A. 有 (yǒu)","isCorrect":false},{"order":1,"content":"B. 会 (huì)","isCorrect":true},{"order":2,"content":"C. 是 (shì)","isCorrect":false},{"order":3,"content":"D. 叫 (jiào)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk1c1q019","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 他是老师，我___是老师。\nTā shì lǎoshī, wǒ ___ shì lǎoshī.","payload":{"options":[{"order":0,"content":"A. 也 (yě)","isCorrect":true},{"order":1,"content":"B. 很 (hěn)","isCorrect":false},{"order":2,"content":"C. 太 (tài)","isCorrect":false},{"order":3,"content":"D. 吗 (ma)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk1c1q020","section_id":"hsk1c1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. Câu nào đúng trật tự từ?","payload":{"options":[{"order":0,"content":"A. 我老师是。","isCorrect":false},{"order":1,"content":"B. 是我老师。","isCorrect":false},{"order":2,"content":"C. 我是老师。","isCorrect":true},{"order":3,"content":"D. 老师我是。","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk1c1q021","section_id":"hsk1c1s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 是 (shì) / 我 (wǒ) / 学生 (xuéshēng)","payload":{"orderedTokens":["我","是","学生"]},"question_order":1,"points":1},
  {"id":"hsk1c1q022","section_id":"hsk1c1s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 叫 (jiào) / 什么 (shénme) / 你 (nǐ) / 名字 (míngzi)","payload":{"orderedTokens":["你","叫","什么","名字"]},"question_order":2,"points":1},
  {"id":"hsk1c1q023","section_id":"hsk1c1s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 的 (de) / 这 (zhè) / 是 (shì) / 电脑 (diànnǎo) / 我 (wǒ)","payload":{"orderedTokens":["这","是","我","的","电脑"]},"question_order":3,"points":1},
  {"id":"hsk1c1q024","section_id":"hsk1c1s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 吗 (ma) / 是 (shì) / 中国人 (Zhōngguó rén) / 你 (nǐ)","payload":{"orderedTokens":["你","是","中国人","吗"]},"question_order":4,"points":1},
  {"id":"hsk1c1q025","section_id":"hsk1c1s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 两个 (liǎng ge) / 有 (yǒu) / 我 (wǒ) / 孩子 (háizi)","payload":{"orderedTokens":["我","有","两个","孩子"]},"question_order":5,"points":1},
  {"id":"hsk1c1q026","section_id":"hsk1c1s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 口 (kǒu) / 人 (rén) / 几 (jǐ) / 有 (yǒu) / 你家 (nǐ jiā)","payload":{"orderedTokens":["你家","有","几","口","人"]},"question_order":6,"points":1},
  {"id":"hsk1c1q027","section_id":"hsk1c1s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 今天 (jīntiān) / 几 (jǐ) / 星期 (xīngqī)","payload":{"orderedTokens":["今天","星期","几"]},"question_order":7,"points":1},
  {"id":"hsk1c1q028","section_id":"hsk1c1s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 会 (huì) / 我 (wǒ) / 做饭 (zuò fàn) / 妈妈 (māma)","payload":{"orderedTokens":["我","妈妈","会","做饭"]},"question_order":8,"points":1},
  {"id":"hsk1c1q029","section_id":"hsk1c1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 认识你很高兴。\n(Rènshi nǐ hěn gāoxìng.)","payload":{"answerKey":"Rất vui được làm quen với bạn."},"question_order":1,"points":1},
  {"id":"hsk1c1q030","section_id":"hsk1c1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 我姐姐不是老师，她是学生。\n(Wǒ jiějie bú shì lǎoshī, tā shì xuéshēng.)","payload":{"answerKey":"Chị gái tôi không phải là giáo viên, chị ấy là học sinh."},"question_order":2,"points":1},
  {"id":"hsk1c1q031","section_id":"hsk1c1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 他今年二十岁，他喜欢做饭。\n(Tā jīnnián èrshí suì, tā xǐhuan zuò fàn.)","payload":{"answerKey":"Anh ấy năm nay 20 tuổi, anh ấy thích nấu ăn."},"question_order":3,"points":1},
  {"id":"hsk1c1q032","section_id":"hsk1c1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 我家有五口人：爸爸、妈妈、哥哥、妹妹和我。\n(Wǒ jiā yǒu wǔ kǒu rén: bàba, māma, gēge, mèimei hé wǒ.)","payload":{"answerKey":"Nhà tôi có năm người: bố, mẹ, anh trai, em gái và tôi."},"question_order":4,"points":1},
  {"id":"hsk1c1q033","section_id":"hsk1c1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 今天星期天，我休息。\n(Jīntiān Xīngqītiān, wǒ xiūxi.)","payload":{"answerKey":"Hôm nay chủ nhật, tôi nghỉ."},"question_order":5,"points":1},
  {"id":"hsk1c1q034","section_id":"hsk1c1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Tôi tên là Lý Văn, tôi là người Trung Quốc.","payload":{"answerKey":"我叫李文，我是中国人。"},"question_order":1,"points":1},
  {"id":"hsk1c1q035","section_id":"hsk1c1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Đây là bạn gái của tôi.","payload":{"answerKey":"这是我的女朋友。"},"question_order":2,"points":1},
  {"id":"hsk1c1q036","section_id":"hsk1c1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Hôm nay là ngày 8 tháng 5.","payload":{"answerKey":"今天五月八号。"},"question_order":3,"points":1},
  {"id":"hsk1c1q037","section_id":"hsk1c1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Bạn có anh trai không?","payload":{"answerKey":"你有哥哥吗？"},"question_order":4,"points":1},
  {"id":"hsk1c1q038","section_id":"hsk1c1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Bạn có biết nấu ăn không?","payload":{"answerKey":"你会做饭吗？"},"question_order":5,"points":1},
  {"id":"hsk1c1q039","section_id":"hsk1c1s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 李文是学生。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk1c1q040","section_id":"hsk1c1s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 李文家有五口人。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk1c1q041","section_id":"hsk1c1s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 李文的爸爸是老师。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk1c1q042","section_id":"hsk1c1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 李文今年多少岁？(Lǐ Wén jīnnián duōshao suì?)","payload":{"options":[{"order":0,"content":"A. 三岁 (sān suì)","isCorrect":false},{"order":1,"content":"B. 二十岁 (èrshí suì)","isCorrect":true},{"order":2,"content":"C. 十二岁 (shí'èr suì)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk1c1q043","section_id":"hsk1c1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 谁有一个儿子？(Shéi yǒu yí ge érzi?)","payload":{"options":[{"order":0,"content":"A. 李文 (Lǐ Wén)","isCorrect":false},{"order":1,"content":"B. 姐姐 (jiějie)","isCorrect":true},{"order":2,"content":"C. 妈妈 (māma)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk1c1q044","section_id":"hsk1c1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 今天谁休息？(Jīntiān shéi xiūxi?)","payload":{"options":[{"order":0,"content":"A. 爸爸 (bàba)","isCorrect":true},{"order":1,"content":"B. 妈妈 (māma)","isCorrect":false},{"order":2,"content":"C. 姐姐 (jiějie)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk1c1q045","section_id":"hsk1c1s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Nǐ ( jiào ) shénme míngzi?\n你（..........）什么名字？","payload":{"answerKey":"叫","pinyinHint":"jiào"},"question_order":1,"points":1},
  {"id":"hsk1c1q046","section_id":"hsk1c1s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Wǒ shì Zhōngguó ( rén ).\n我是中国（..........）。","payload":{"answerKey":"人","pinyinHint":"rén"},"question_order":2,"points":1},
  {"id":"hsk1c1q047","section_id":"hsk1c1s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Rènshi nǐ hěn gāo ( xìng ).\n认识你很高（..........）。","payload":{"answerKey":"兴","pinyinHint":"xìng"},"question_order":3,"points":1},
  {"id":"hsk1c1q048","section_id":"hsk1c1s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Wǒ jīnnián èrshí ( suì ).\n我今年二十（..........）。","payload":{"answerKey":"岁","pinyinHint":"suì"},"question_order":4,"points":1},
  {"id":"hsk1c1q049","section_id":"hsk1c1s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Jīntiān xīngqī ( jǐ )?\n今天星期（..........）？","payload":{"answerKey":"几","pinyinHint":"jǐ"},"question_order":5,"points":1},
  {"id":"hsk1c1q050","section_id":"hsk1c1s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 30–50 chữ Hán giới thiệu bản thân và gia đình bạn.\nGợi ý dùng: 叫、是、今年……岁、有……口人、会、喜欢","payload":{"rubric":"Viết đoạn văn khoảng 30–50 chữ Hán giới thiệu bản thân và gia đình. Gợi ý: 叫、是、今年……岁、有……口人、会、喜欢. Bài viết mẫu tham khảo: 大家好！我叫阿安，是越南人，今年十八岁，是学生。我家有四口人：爸爸、妈妈、妹妹和我。我爸爸是老师，我妈妈会做饭。我很喜欢我的家。"},"question_order":1,"points":1},
  {"id":"hsk1c2q001","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “手机” là:","payload":{"options":[{"order":0,"content":"A. shōujī","isCorrect":false},{"order":1,"content":"B. shǒuji","isCorrect":false},{"order":2,"content":"C. shǒujī","isCorrect":true},{"order":3,"content":"D. sǒujī","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk1c2q002","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “漂亮” là:","payload":{"options":[{"order":0,"content":"A. piàoliang","isCorrect":true},{"order":1,"content":"B. piàoliàng","isCorrect":false},{"order":2,"content":"C. piāoliang","isCorrect":false},{"order":3,"content":"D. biàoliang","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk1c2q003","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Nghĩa của từ “超市” (chāoshì) là:","payload":{"options":[{"order":0,"content":"A. Hiệu sách","isCorrect":false},{"order":1,"content":"B. Bệnh viện","isCorrect":false},{"order":2,"content":"C. Rạp chiếu phim","isCorrect":false},{"order":3,"content":"D. Siêu thị","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk1c2q004","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “rẻ”?","payload":{"options":[{"order":0,"content":"A. 贵 (guì)","isCorrect":false},{"order":1,"content":"B. 便宜 (piányi)","isCorrect":true},{"order":2,"content":"C. 漂亮 (piàoliang)","isCorrect":false},{"order":3,"content":"D. 好看 (hǎokàn)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk1c2q005","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. 我想___超市买东西。\nWǒ xiǎng ___ chāoshì mǎi dōngxi.","payload":{"options":[{"order":0,"content":"A. 在 (zài)","isCorrect":false},{"order":1,"content":"B. 是 (shì)","isCorrect":false},{"order":2,"content":"C. 去 (qù)","isCorrect":true},{"order":3,"content":"D. 有 (yǒu)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk1c2q006","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. A: 我们___去西安饭店？\nA: Wǒmen ___ qù Xī'ān Fàndiàn?  B: 坐出租车去吧。","payload":{"options":[{"order":0,"content":"A. 什么 (shénme)","isCorrect":false},{"order":1,"content":"B. 怎么 (zěnme)","isCorrect":true},{"order":2,"content":"C. 哪儿 (nǎr)","isCorrect":false},{"order":3,"content":"D. 几 (jǐ)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk1c2q007","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 现在八点___，我们去上课吧。\nXiànzài bā diǎn ___, wǒmen qù shàngkè ba.","payload":{"options":[{"order":0,"content":"A. 号 (hào)","isCorrect":false},{"order":1,"content":"B. 月 (yuè)","isCorrect":false},{"order":2,"content":"C. 岁 (suì)","isCorrect":false},{"order":3,"content":"D. 半 (bàn)","isCorrect":true}]},"question_order":7,"points":1},
  {"id":"hsk1c2q008","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. Câu nào đúng trật tự từ?","payload":{"options":[{"order":0,"content":"A. 我下班晚上六点半。","isCorrect":false},{"order":1,"content":"B. 晚上我下班六点半。","isCorrect":false},{"order":2,"content":"C. 我晚上六点半下班。","isCorrect":true},{"order":3,"content":"D. 我六点半下班晚上。","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk1c2q009","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 妈妈做饭___。\nMāma zuò fàn ___.","payload":{"options":[{"order":0,"content":"A. 呢 (ne)","isCorrect":true},{"order":1,"content":"B. 吗 (ma)","isCorrect":false},{"order":2,"content":"C. 吧 (ba)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk1c2q010","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 我们一起去看电影___！\nWǒmen yìqǐ qù kàn diànyǐng ___!","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 呢 (ne)","isCorrect":false},{"order":2,"content":"C. 的 (de)","isCorrect":false},{"order":3,"content":"D. 吧 (ba)","isCorrect":true}]},"question_order":10,"points":1},
  {"id":"hsk1c2q011","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. Từ nào là phương vị từ?","payload":{"options":[{"order":0,"content":"A. 桌子 (zhuōzi)","isCorrect":false},{"order":1,"content":"B. 前边 (qiánbian)","isCorrect":true},{"order":2,"content":"C. 房间 (fángjiān)","isCorrect":false},{"order":3,"content":"D. 学校 (xuéxiào)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk1c2q012","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 我爸爸___医院工作。\nWǒ bàba ___ yīyuàn gōngzuò.","payload":{"options":[{"order":0,"content":"A. 是 (shì)","isCorrect":false},{"order":1,"content":"B. 有 (yǒu)","isCorrect":false},{"order":2,"content":"C. 去 (qù)","isCorrect":false},{"order":3,"content":"D. 在 (zài)","isCorrect":true}]},"question_order":12,"points":1},
  {"id":"hsk1c2q013","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 你明天___去吗？\nNǐ míngtiān ___ qù ma?","payload":{"options":[{"order":0,"content":"A. 是 (shì)","isCorrect":false},{"order":1,"content":"B. 有 (yǒu)","isCorrect":false},{"order":2,"content":"C. 能 (néng)","isCorrect":true},{"order":3,"content":"D. 在 (zài)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk1c2q014","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 桌子上___一本书。\nZhuōzi shang ___ yì běn shū.","payload":{"options":[{"order":0,"content":"A. 有 (yǒu)","isCorrect":true},{"order":1,"content":"B. 太 (tài)","isCorrect":false},{"order":2,"content":"C. 在 (zài)","isCorrect":false},{"order":3,"content":"D. 去 (qù)","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk1c2q015","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. Câu nào đúng trật tự từ?","payload":{"options":[{"order":0,"content":"A. 我明天上午在学校学习。","isCorrect":true},{"order":1,"content":"B. 我在学校明天上午学习。","isCorrect":false},{"order":2,"content":"C. 我学习在学校明天上午。","isCorrect":false},{"order":3,"content":"D. 明天上午我学习在学校。","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk1c2q016","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 这是我___一次去西安。\nZhè shì wǒ ___ yī cì qù Xī'ān.","payload":{"options":[{"order":0,"content":"A. 个 (gè)","isCorrect":false},{"order":1,"content":"B. 本 (běn)","isCorrect":false},{"order":2,"content":"C. 号 (hào)","isCorrect":false},{"order":3,"content":"D. 第 (dì)","isCorrect":true}]},"question_order":16,"points":1},
  {"id":"hsk1c2q017","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 这个苹果三块___。\nZhège píngguǒ sān kuài ___.","payload":{"options":[{"order":0,"content":"A. 个 (gè)","isCorrect":false},{"order":1,"content":"B. 件 (jiàn)","isCorrect":false},{"order":2,"content":"C. 钱 (qián)","isCorrect":true},{"order":3,"content":"D. 本 (běn)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk1c2q018","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 这件衣服___贵。\nZhè jiàn yīfu ___ guì.","payload":{"options":[{"order":0,"content":"A. 是 (shì)","isCorrect":false},{"order":1,"content":"B. 很 (hěn)","isCorrect":true},{"order":2,"content":"C. 有 (yǒu)","isCorrect":false},{"order":3,"content":"D. 在 (zài)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk1c2q019","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. A: 这件衣服___？  B: 很漂亮。\nA: Zhè jiàn yīfu ___?  B: Hěn piàoliang.","payload":{"options":[{"order":0,"content":"A. 怎么 (zěnme)","isCorrect":false},{"order":1,"content":"B. 怎么样 (zěnmeyàng)","isCorrect":true},{"order":2,"content":"C. 什么 (shénme)","isCorrect":false},{"order":3,"content":"D. 几 (jǐ)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk1c2q020","section_id":"hsk1c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 我想买一___衣服。\nWǒ xiǎng mǎi yí ___ yīfu.","payload":{"options":[{"order":0,"content":"A. 件 (jiàn)","isCorrect":true},{"order":1,"content":"B. 本 (běn)","isCorrect":false},{"order":2,"content":"C. 口 (kǒu)","isCorrect":false},{"order":3,"content":"D. 号 (hào)","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk1c2q021","section_id":"hsk1c2s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 想 (xiǎng) / 我 (wǒ) / 手机 (shǒujī) / 买 (mǎi)","payload":{"orderedTokens":["我","想","买","手机"]},"question_order":1,"points":1},
  {"id":"hsk1c2q022","section_id":"hsk1c2s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 坐 (zuò) / 去 (qù) / 我们 (wǒmen) / 出租车 (chūzūchē) / 吧 (ba)","payload":{"orderedTokens":["我们","坐","出租车","去","吧"]},"question_order":2,"points":1},
  {"id":"hsk1c2q023","section_id":"hsk1c2s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 点 (diǎn) / 现在 (xiànzài) / 几 (jǐ)","payload":{"orderedTokens":["现在","几","点"]},"question_order":3,"points":1},
  {"id":"hsk1c2q024","section_id":"hsk1c2s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 呢 (ne) / 看 (kàn) / 电视 (diànshì) / 爸爸 (bàba)","payload":{"orderedTokens":["爸爸","看","电视","呢"]},"question_order":4,"points":1},
  {"id":"hsk1c2q025","section_id":"hsk1c2s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 在 (zài) / 工作 (gōngzuò) / 医院 (yīyuàn) / 我妈妈 (wǒ māma)","payload":{"orderedTokens":["我妈妈","在","医院","工作"]},"question_order":5,"points":1},
  {"id":"hsk1c2q026","section_id":"hsk1c2s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 有 (yǒu) / 桌子上 (zhuōzi shang) / 一本书 (yì běn shū)","payload":{"orderedTokens":["桌子上","有","一本书"]},"question_order":6,"points":1},
  {"id":"hsk1c2q027","section_id":"hsk1c2s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 学校 (xuéxiào) / 明天上午 (míngtiān shàngwǔ) / 我 (wǒ) / 在 (zài) / 学习 (xuéxí)","payload":{"orderedTokens":["我","明天上午","在","学校","学习"]},"question_order":7,"points":1},
  {"id":"hsk1c2q028","section_id":"hsk1c2s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 便宜 (piányi) / 很 (hěn) / 苹果 (píngguǒ) / 这儿的 (zhèr de)","payload":{"orderedTokens":["这儿的","苹果","很","便宜"]},"question_order":8,"points":1},
  {"id":"hsk1c2q029","section_id":"hsk1c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 你的手机号是多少？\n(Nǐ de shǒujī hào shì duōshao?)","payload":{"answerKey":"Số điện thoại di động của bạn là bao nhiêu?"},"question_order":1,"points":1},
  {"id":"hsk1c2q030","section_id":"hsk1c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 我们怎么去超市？\n(Wǒmen zěnme qù chāoshì?)","payload":{"answerKey":"Chúng ta đi siêu thị bằng cách nào?"},"question_order":2,"points":1},
  {"id":"hsk1c2q031","section_id":"hsk1c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 我晚上六点半下班。\n(Wǒ wǎnshang liù diǎn bàn xiàbān.)","payload":{"answerKey":"Tôi tan làm lúc 6 giờ rưỡi tối."},"question_order":3,"points":1},
  {"id":"hsk1c2q032","section_id":"hsk1c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 我家前边有一个书店。\n(Wǒ jiā qiánbian yǒu yí ge shūdiàn.)","payload":{"answerKey":"Phía trước nhà tôi có một hiệu sách."},"question_order":4,"points":1},
  {"id":"hsk1c2q033","section_id":"hsk1c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 这件衣服很漂亮，多少钱？\n(Zhè jiàn yīfu hěn piàoliang, duōshao qián?)","payload":{"answerKey":"Cái áo này rất đẹp, bao nhiêu tiền?"},"question_order":5,"points":1},
  {"id":"hsk1c2q034","section_id":"hsk1c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Tôi muốn đi siêu thị mua đồ.","payload":{"answerKey":"我想去超市买东西。"},"question_order":1,"points":1},
  {"id":"hsk1c2q035","section_id":"hsk1c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Bây giờ là 8 giờ 15 phút.","payload":{"answerKey":"现在八点十五分。"},"question_order":2,"points":1},
  {"id":"hsk1c2q036","section_id":"hsk1c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Con mèo ở dưới gầm bàn.","payload":{"answerKey":"猫在桌子下边。"},"question_order":3,"points":1},
  {"id":"hsk1c2q037","section_id":"hsk1c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Ngày mai bạn có thể đi không?","payload":{"answerKey":"你明天能去吗？"},"question_order":4,"points":1},
  {"id":"hsk1c2q038","section_id":"hsk1c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Táo ở đây rẻ thật!","payload":{"answerKey":"这儿的苹果真便宜！"},"question_order":5,"points":1},
  {"id":"hsk1c2q039","section_id":"hsk1c2s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 今天是星期天。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk1c2q040","section_id":"hsk1c2s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 超市在学校外边。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk1c2q041","section_id":"hsk1c2s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 这儿的苹果很贵。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk1c2q042","section_id":"hsk1c2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 苹果多少钱一个？(Píngguǒ duōshao qián yí ge?)","payload":{"options":[{"order":0,"content":"A. 一块 (yí kuài)","isCorrect":false},{"order":1,"content":"B. 一块五 (yí kuài wǔ)","isCorrect":true},{"order":2,"content":"C. 五块 (wǔ kuài)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk1c2q043","section_id":"hsk1c2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 那件衣服多少钱？(Nà jiàn yīfu duōshao qián?)","payload":{"options":[{"order":0,"content":"A. 三十块 (sānshí kuài)","isCorrect":false},{"order":1,"content":"B. 一百块 (yìbǎi kuài)","isCorrect":false},{"order":2,"content":"C. 三百块 (sānbǎi kuài)","isCorrect":true}]},"question_order":5,"points":1},
  {"id":"hsk1c2q044","section_id":"hsk1c2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 他们在哪儿吃晚饭？(Tāmen zài nǎr chī wǎnfàn?)","payload":{"options":[{"order":0,"content":"A. 超市 (chāoshì)","isCorrect":false},{"order":1,"content":"B. 西安饭店 (Xī'ān Fàndiàn)","isCorrect":true},{"order":2,"content":"C. 电影院 (diànyǐngyuàn)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk1c2q045","section_id":"hsk1c2s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Wǒ xiǎng mǎi yí ge shǒu ( jī ).\n我想买一个手（..........）。","payload":{"answerKey":"机","pinyinHint":"jī"},"question_order":1,"points":1},
  {"id":"hsk1c2q046","section_id":"hsk1c2s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Xiànzài jǐ ( diǎn )?\n现在几（..........）？","payload":{"answerKey":"点","pinyinHint":"diǎn"},"question_order":2,"points":1},
  {"id":"hsk1c2q047","section_id":"hsk1c2s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Wǒ bàba shì yī ( shēng ).\n我爸爸是医（..........）。","payload":{"answerKey":"生","pinyinHint":"shēng"},"question_order":3,"points":1},
  {"id":"hsk1c2q048","section_id":"hsk1c2s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Zhè jiàn yīfu hěn piào ( liang ).\n这件衣服很漂（..........）。","payload":{"answerKey":"亮","pinyinHint":"liang"},"question_order":4,"points":1},
  {"id":"hsk1c2q049","section_id":"hsk1c2s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Zhèr de píngguǒ zhēn pián ( yi )!\n这儿的苹果真便（..........）！","payload":{"answerKey":"宜","pinyinHint":"yi"},"question_order":5,"points":1},
  {"id":"hsk1c2q050","section_id":"hsk1c2s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 30–50 chữ Hán kể về một ngày của bạn (mấy giờ, ở đâu, làm gì).\nGợi ý dùng: ……点、在……、去……、想、吧","payload":{"rubric":"Viết đoạn văn khoảng 30–50 chữ Hán kể về một ngày của bạn, nêu thời gian, địa điểm và hoạt động. Gợi ý: ……点、在……、去……、想、吧. Bài viết mẫu tham khảo: 我是学生。我早上八点去学校上课。中午十二点，我在学校吃午饭。下午五点下课。晚上我在家看电视、读书。星期天我想和朋友去看电影。"},"question_order":1,"points":1},
  {"id":"hsk1c3q001","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “睡觉” là:","payload":{"options":[{"order":0,"content":"A. shuìjiào","isCorrect":true},{"order":1,"content":"B. shuìjiāo","isCorrect":false},{"order":2,"content":"C. suìjiào","isCorrect":false},{"order":3,"content":"D. shuǐjiào","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk1c3q002","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “天气” là:","payload":{"options":[{"order":0,"content":"A. tiānqi","isCorrect":false},{"order":1,"content":"B. tiānqì","isCorrect":true},{"order":2,"content":"C. tiánqì","isCorrect":false},{"order":3,"content":"D. diānqì","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk1c3q003","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Nghĩa của từ “下雨” (xià yǔ) là:","payload":{"options":[{"order":0,"content":"A. Tuyết rơi","isCorrect":false},{"order":1,"content":"B. Trời nóng","isCorrect":false},{"order":2,"content":"C. Trời mưa","isCorrect":true},{"order":3,"content":"D. Trời lạnh","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk1c3q004","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “hỏi”?","payload":{"options":[{"order":0,"content":"A. 说 (shuō)","isCorrect":false},{"order":1,"content":"B. 听 (tīng)","isCorrect":false},{"order":2,"content":"C. 写 (xiě)","isCorrect":false},{"order":3,"content":"D. 问 (wèn)","isCorrect":true}]},"question_order":4,"points":1},
  {"id":"hsk1c3q005","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. Câu hỏi chính phản nào đúng?","payload":{"options":[{"order":0,"content":"A. 你是不是老师？","isCorrect":true},{"order":1,"content":"B. 你是不老师吗？","isCorrect":false},{"order":2,"content":"C. 你不是是老师？","isCorrect":false},{"order":3,"content":"D. 你是不是老师吗？","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk1c3q006","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 我哥哥___开车呢。\nWǒ gēge ___ kāichē ne.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":false},{"order":1,"content":"B. 要 (yào)","isCorrect":false},{"order":2,"content":"C. 正在 (zhèngzài)","isCorrect":true},{"order":3,"content":"D. 都 (dōu)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk1c3q007","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 我明天___去北京。\nWǒ míngtiān ___ qù Běijīng.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":false},{"order":1,"content":"B. 要 (yào)","isCorrect":true},{"order":2,"content":"C. 正在 (zhèngzài)","isCorrect":false},{"order":3,"content":"D. 都 (dōu)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk1c3q008","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. 下雨___，我们不去了。\nXià yǔ ___, wǒmen bú qù le.","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 呢 (ne)","isCorrect":false},{"order":2,"content":"C. 吧 (ba)","isCorrect":false},{"order":3,"content":"D. 了 (le)","isCorrect":true}]},"question_order":8,"points":1},
  {"id":"hsk1c3q009","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 今天太冷___！\nJīntiān tài lěng ___!","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":true},{"order":1,"content":"B. 吗 (ma)","isCorrect":false},{"order":2,"content":"C. 呢 (ne)","isCorrect":false},{"order":3,"content":"D. 吧 (ba)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk1c3q010","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 我___坐这儿吗？\nWǒ ___ zuò zhèr ma?","payload":{"options":[{"order":0,"content":"A. 是 (shì)","isCorrect":false},{"order":1,"content":"B. 在 (zài)","isCorrect":false},{"order":2,"content":"C. 可以 (kěyǐ)","isCorrect":true},{"order":3,"content":"D. 太 (tài)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk1c3q011","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 我可以看___吗？\nWǒ kěyǐ kàn ___ ma?","payload":{"options":[{"order":0,"content":"A. 一点儿 (yìdiǎnr)","isCorrect":false},{"order":1,"content":"B. 一下 (yíxià)","isCorrect":true},{"order":2,"content":"C. 有点儿 (yǒudiǎnr)","isCorrect":false},{"order":3,"content":"D. 一些 (yìxiē)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk1c3q012","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 请___我一杯茶。\nQǐng ___ wǒ yì bēi chá.","payload":{"options":[{"order":0,"content":"A. 在 (zài)","isCorrect":false},{"order":1,"content":"B. 是 (shì)","isCorrect":false},{"order":2,"content":"C. 有 (yǒu)","isCorrect":false},{"order":3,"content":"D. 给 (gěi)","isCorrect":true}]},"question_order":12,"points":1},
  {"id":"hsk1c3q013","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 昨天我看___一个电影。\nZuótiān wǒ kàn ___ yí ge diànyǐng.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":true},{"order":1,"content":"B. 吗 (ma)","isCorrect":false},{"order":2,"content":"C. 呢 (ne)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk1c3q014","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 我们___是大学生。\nWǒmen ___ shì dàxuéshēng.","payload":{"options":[{"order":0,"content":"A. 太 (tài)","isCorrect":false},{"order":1,"content":"B. 很 (hěn)","isCorrect":false},{"order":2,"content":"C. 都 (dōu)","isCorrect":true},{"order":3,"content":"D. 正在 (zhèngzài)","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk1c3q015","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 他会说汉语，___会写汉字。\nTā huì shuō Hànyǔ, ___ huì xiě Hànzì.","payload":{"options":[{"order":0,"content":"A. 都 (dōu)","isCorrect":false},{"order":1,"content":"B. 太 (tài)","isCorrect":false},{"order":2,"content":"C. 了 (le)","isCorrect":false},{"order":3,"content":"D. 还 (hái)","isCorrect":true}]},"question_order":15,"points":1},
  {"id":"hsk1c3q016","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. Câu nào đúng?","payload":{"options":[{"order":0,"content":"A. 我昨天睡觉了八个小时。","isCorrect":false},{"order":1,"content":"B. 我昨天睡了八个小时觉。","isCorrect":true},{"order":2,"content":"C. 我昨天八个小时睡觉了。","isCorrect":false},{"order":3,"content":"D. 我睡觉昨天八个小时。","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk1c3q017","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. A: 今天天气怎么样？  B: 今天___热。\nA: Jīntiān tiānqì zěnmeyàng?  B: Jīntiān ___ rè.","payload":{"options":[{"order":0,"content":"A. 一点儿 (yìdiǎnr)","isCorrect":false},{"order":1,"content":"B. 一下 (yíxià)","isCorrect":false},{"order":2,"content":"C. 有点儿 (yǒudiǎnr)","isCorrect":true},{"order":3,"content":"D. 一些 (yìxiē)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk1c3q018","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 你明天___时间吗？\nNǐ míngtiān ___ shíjiān ma?","payload":{"options":[{"order":0,"content":"A. 有 (yǒu)","isCorrect":true},{"order":1,"content":"B. 是 (shì)","isCorrect":false},{"order":2,"content":"C. 在 (zài)","isCorrect":false},{"order":3,"content":"D. 要 (yào)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk1c3q019","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. A: 他在___呢？  B: 他在睡觉呢。\nA: Tā zài ___ ne?  B: Tā zài shuìjiào ne.","payload":{"options":[{"order":0,"content":"A. 哪儿 (nǎr)","isCorrect":false},{"order":1,"content":"B. 做什么 (zuò shénme)","isCorrect":true},{"order":2,"content":"C. 谁 (shéi)","isCorrect":false},{"order":3,"content":"D. 几 (jǐ)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk1c3q020","section_id":"hsk1c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 我___在北京。\nWǒ ___ zài Běijīng.","payload":{"options":[{"order":0,"content":"A. 坐 (zuò)","isCorrect":false},{"order":1,"content":"B. 睡 (shuì)","isCorrect":false},{"order":2,"content":"C. 开 (kāi)","isCorrect":false},{"order":3,"content":"D. 住 (zhù)","isCorrect":true}]},"question_order":20,"points":1},
  {"id":"hsk1c3q021","section_id":"hsk1c3s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 是不是 (shì bu shì) / 你 (nǐ) / 大学生 (dàxuéshēng)","payload":{"orderedTokens":["你","是不是","大学生"]},"question_order":1,"points":1},
  {"id":"hsk1c3q022","section_id":"hsk1c3s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 正在 (zhèngzài) / 我哥哥 (wǒ gēge) / 开车 (kāichē) / 呢 (ne)","payload":{"orderedTokens":["我哥哥","正在","开车","呢"]},"question_order":2,"points":1},
  {"id":"hsk1c3q023","section_id":"hsk1c3s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 太 (tài) / 了 (le) / 今天 (jīntiān) / 冷 (lěng)","payload":{"orderedTokens":["今天","太","冷","了"]},"question_order":3,"points":1},
  {"id":"hsk1c3q024","section_id":"hsk1c3s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 一杯茶 (yì bēi chá) / 请 (qǐng) / 我 (wǒ) / 给 (gěi)","payload":{"orderedTokens":["请","给","我","一杯茶"]},"question_order":4,"points":1},
  {"id":"hsk1c3q025","section_id":"hsk1c3s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 可以 (kěyǐ) / 吗 (ma) / 这儿 (zhèr) / 我 (wǒ) / 坐 (zuò)","payload":{"orderedTokens":["我","可以","坐","这儿","吗"]},"question_order":5,"points":1},
  {"id":"hsk1c3q026","section_id":"hsk1c3s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 了 (le) / 一个 (yí ge) / 我 (wǒ) / 电影 (diànyǐng) / 看 (kàn)","payload":{"orderedTokens":["我","看","了","一个","电影"]},"question_order":6,"points":1},
  {"id":"hsk1c3q027","section_id":"hsk1c3s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 都 (dōu) / 我们 (wǒmen) / 中学生 (zhōngxuéshēng) / 是 (shì)","payload":{"orderedTokens":["我们","都","是","中学生"]},"question_order":7,"points":1},
  {"id":"hsk1c3q028","section_id":"hsk1c3s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 飞机 (fēijī) / 坐 (zuò) / 去北京 (qù Běijīng) / 我们 (wǒmen) / 要 (yào)","payload":{"orderedTokens":["我们","要","坐","飞机","去北京"]},"question_order":8,"points":1},
  {"id":"hsk1c3q029","section_id":"hsk1c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 我在北京读大学，我是大学生。\n(Wǒ zài Běijīng dú dàxué, wǒ shì dàxuéshēng.)","payload":{"answerKey":"Tôi học đại học ở Bắc Kinh, tôi là sinh viên."},"question_order":1,"points":1},
  {"id":"hsk1c3q030","section_id":"hsk1c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 昨天下雪了，今天有点儿冷。\n(Zuótiān xià xuě le, jīntiān yǒudiǎnr lěng.)","payload":{"answerKey":"Hôm qua tuyết rơi, hôm nay hơi lạnh."},"question_order":2,"points":1},
  {"id":"hsk1c3q031","section_id":"hsk1c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 请问，你知道王老师在哪儿吗？\n(Qǐngwèn, nǐ zhīdào Wáng lǎoshī zài nǎr ma?)","payload":{"answerKey":"Xin hỏi, bạn có biết thầy Vương ở đâu không?"},"question_order":3,"points":1},
  {"id":"hsk1c3q032","section_id":"hsk1c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 先生，您要喝什么？——我要一杯茶。\n(Xiānsheng, nín yào hē shénme? —— Wǒ yào yì bēi chá.)","payload":{"answerKey":"Thưa ông, ông muốn uống gì? – Tôi muốn một cốc trà."},"question_order":4,"points":1},
  {"id":"hsk1c3q033","section_id":"hsk1c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 北京很大，也很好玩儿。\n(Běijīng hěn dà, yě hěn hǎowánr.)","payload":{"answerKey":"Bắc Kinh rất lớn, cũng rất vui."},"question_order":5,"points":1},
  {"id":"hsk1c3q034","section_id":"hsk1c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Bạn có biết lái xe không? (dùng câu hỏi chính phản)","payload":{"answerKey":"你会不会开车？"},"question_order":1,"points":1},
  {"id":"hsk1c3q035","section_id":"hsk1c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Hôm qua trời mưa.","payload":{"answerKey":"昨天下雨了。"},"question_order":2,"points":1},
  {"id":"hsk1c3q036","section_id":"hsk1c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Bố tôi đang ngủ.","payload":{"answerKey":"我爸爸正在睡觉。","acceptedAnswers":["我爸爸正在睡觉呢。","我爸爸在睡觉呢。"]},"question_order":3,"points":1},
  {"id":"hsk1c3q037","section_id":"hsk1c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Tôi có thể xem một chút được không?","payload":{"answerKey":"我可以看一下吗？"},"question_order":4,"points":1},
  {"id":"hsk1c3q038","section_id":"hsk1c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Năm ngoái tôi sống ở Bắc Kinh.","payload":{"answerKey":"去年我住在北京。"},"question_order":5,"points":1},
  {"id":"hsk1c3q039","section_id":"hsk1c3s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 李文的家人都在北京。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk1c3q040","section_id":"hsk1c3s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 飞机下午三点到西安。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk1c3q041","section_id":"hsk1c3s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 西安昨天下雨了。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk1c3q042","section_id":"hsk1c3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 李文明天怎么回家？(Lǐ Wén míngtiān zěnme huí jiā?)","payload":{"options":[{"order":0,"content":"A. 坐火车 (zuò huǒchē)","isCorrect":false},{"order":1,"content":"B. 坐飞机 (zuò fēijī)","isCorrect":true},{"order":2,"content":"C. 开车 (kāichē)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk1c3q043","section_id":"hsk1c3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 李文的妈妈喜欢做什么？(Lǐ Wén de māma xǐhuan zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 喝茶 (hē chá)","isCorrect":false},{"order":1,"content":"B. 看书 (kàn shū)","isCorrect":true},{"order":2,"content":"C. 开车 (kāichē)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk1c3q044","section_id":"hsk1c3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 李文的爸爸喜欢喝什么？(Lǐ Wén de bàba xǐhuan hē shénme?)","payload":{"options":[{"order":0,"content":"A. 茶 (chá)","isCorrect":true},{"order":1,"content":"B. 牛奶 (niúnǎi)","isCorrect":false},{"order":2,"content":"C. 水 (shuǐ)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk1c3q045","section_id":"hsk1c3s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Wǒ yào ( shuì ) jiào le.\n我要（..........）觉了。","payload":{"answerKey":"睡","pinyinHint":"shuì"},"question_order":1,"points":1},
  {"id":"hsk1c3q046","section_id":"hsk1c3s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Jīntiān tiān ( qì ) zěnmeyàng?\n今天天（..........）怎么样？","payload":{"answerKey":"气","pinyinHint":"qì"},"question_order":2,"points":1},
  {"id":"hsk1c3q047","section_id":"hsk1c3s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Zuótiān xià ( xuě ) le.\n昨天下（..........）了。","payload":{"answerKey":"雪","pinyinHint":"xuě"},"question_order":3,"points":1},
  {"id":"hsk1c3q048","section_id":"hsk1c3s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Wǒ huì xiě Hàn ( zì ).\n我会写汉（..........）。","payload":{"answerKey":"字","pinyinHint":"zì"},"question_order":4,"points":1},
  {"id":"hsk1c3q049","section_id":"hsk1c3s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Wǒ ài wǒ de jiā ( rén ).\n我爱我的家（..........）。","payload":{"answerKey":"人","pinyinHint":"rén"},"question_order":5,"points":1},
  {"id":"hsk1c3q050","section_id":"hsk1c3s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 30–50 chữ Hán kể về ngày hôm qua của bạn.\nGợi ý dùng: 了、太……了、都、还、有点儿","payload":{"rubric":"Viết đoạn văn khoảng 30–50 chữ Hán kể về ngày hôm qua, sử dụng một số cấu trúc gợi ý: 了、太……了、都、还、有点儿. Bài viết mẫu tham khảo: 昨天是星期天，天气太冷了，还下雪了。我和家人都在家。爸爸看了一个电影，妈妈做了饺子。我写了很多汉字。晚上十点我睡觉了。"},"question_order":1,"points":1},
  {"id":"hsk1reviewq001","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “学生” là:","payload":{"options":[{"order":0,"content":"A. xuésheng","isCorrect":false},{"order":1,"content":"B. xuéshēng","isCorrect":true},{"order":2,"content":"C. xuěshēng","isCorrect":false},{"order":3,"content":"D. xiéshēng","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk1reviewq002","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “朋友” là:","payload":{"options":[{"order":0,"content":"A. péngyǒu","isCorrect":false},{"order":1,"content":"B. pěngyou","isCorrect":false},{"order":2,"content":"C. pēngyou","isCorrect":false},{"order":3,"content":"D. péngyou","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk1reviewq003","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Phiên âm đúng của từ “喜欢” là:","payload":{"options":[{"order":0,"content":"A. xǐhuan","isCorrect":true},{"order":1,"content":"B. xīhuan","isCorrect":false},{"order":2,"content":"C. xǐhuàn","isCorrect":false},{"order":3,"content":"D. xíhuan","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk1reviewq004","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Nghĩa của từ “医院” (yīyuàn) là:","payload":{"options":[{"order":0,"content":"A. Trường học","isCorrect":false},{"order":1,"content":"B. Khách sạn","isCorrect":false},{"order":2,"content":"C. Bệnh viện","isCorrect":true},{"order":3,"content":"D. Cửa hàng","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk1reviewq005","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. Nghĩa của từ “昨天” (zuótiān) là:","payload":{"options":[{"order":0,"content":"A. Hôm nay","isCorrect":false},{"order":1,"content":"B. Ngày mai","isCorrect":false},{"order":2,"content":"C. Hôm qua","isCorrect":true},{"order":3,"content":"D. Năm ngoái","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk1reviewq006","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. Từ nào có nghĩa là “đắt”?","payload":{"options":[{"order":0,"content":"A. 便宜 (piányi)","isCorrect":false},{"order":1,"content":"B. 贵 (guì)","isCorrect":true},{"order":2,"content":"C. 少 (shǎo)","isCorrect":false},{"order":3,"content":"D. 小 (xiǎo)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk1reviewq007","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. Từ trái nghĩa với “冷” (lěng) là:","payload":{"options":[{"order":0,"content":"A. 大 (dà)","isCorrect":false},{"order":1,"content":"B. 多 (duō)","isCorrect":false},{"order":2,"content":"C. 好 (hǎo)","isCorrect":false},{"order":3,"content":"D. 热 (rè)","isCorrect":true}]},"question_order":7,"points":1},
  {"id":"hsk1reviewq008","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. Từ trái nghĩa với “大” (dà) là:","payload":{"options":[{"order":0,"content":"A. 小 (xiǎo)","isCorrect":true},{"order":1,"content":"B. 多 (duō)","isCorrect":false},{"order":2,"content":"C. 少 (shǎo)","isCorrect":false},{"order":3,"content":"D. 新 (xīn)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk1reviewq009","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 我有三___书。\nWǒ yǒu sān ___ shū.","payload":{"options":[{"order":0,"content":"A. 个 (gè)","isCorrect":false},{"order":1,"content":"B. 件 (jiàn)","isCorrect":false},{"order":2,"content":"C. 本 (běn)","isCorrect":true},{"order":3,"content":"D. 口 (kǒu)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk1reviewq010","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 我想买两___衣服。\nWǒ xiǎng mǎi liǎng ___ yīfu.","payload":{"options":[{"order":0,"content":"A. 本 (běn)","isCorrect":false},{"order":1,"content":"B. 件 (jiàn)","isCorrect":true},{"order":2,"content":"C. 口 (kǒu)","isCorrect":false},{"order":3,"content":"D. 岁 (suì)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk1reviewq011","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. A: 他是___？  B: 他是我哥哥。\nA: Tā shì ___?  B: Tā shì wǒ gēge.","payload":{"options":[{"order":0,"content":"A. 什么 (shénme)","isCorrect":false},{"order":1,"content":"B. 哪 (nǎ)","isCorrect":false},{"order":2,"content":"C. 几 (jǐ)","isCorrect":false},{"order":3,"content":"D. 谁 (shéi)","isCorrect":true}]},"question_order":11,"points":1},
  {"id":"hsk1reviewq012","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 你是___国人？\nNǐ shì ___ guó rén?","payload":{"options":[{"order":0,"content":"A. 哪 (nǎ)","isCorrect":true},{"order":1,"content":"B. 谁 (shéi)","isCorrect":false},{"order":2,"content":"C. 什么 (shénme)","isCorrect":false},{"order":3,"content":"D. 几 (jǐ)","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk1reviewq013","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 我是老师，你___？\nWǒ shì lǎoshī, nǐ ___?","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 呢 (ne)","isCorrect":true},{"order":2,"content":"C. 吧 (ba)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk1reviewq014","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 这是你___手机吗？\nZhè shì nǐ ___ shǒujī ma?","payload":{"options":[{"order":0,"content":"A. 呢 (ne)","isCorrect":false},{"order":1,"content":"B. 吧 (ba)","isCorrect":false},{"order":2,"content":"C. 的 (de)","isCorrect":true},{"order":3,"content":"D. 了 (le)","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk1reviewq015","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 我妈妈___做饺子。\nWǒ māma ___ zuò jiǎozi.","payload":{"options":[{"order":0,"content":"A. 是 (shì)","isCorrect":false},{"order":1,"content":"B. 有 (yǒu)","isCorrect":false},{"order":2,"content":"C. 在 (zài)","isCorrect":false},{"order":3,"content":"D. 会 (huì)","isCorrect":true}]},"question_order":15,"points":1},
  {"id":"hsk1reviewq016","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 我___去超市买东西。\nWǒ ___ qù chāoshì mǎi dōngxi.","payload":{"options":[{"order":0,"content":"A. 是 (shì)","isCorrect":false},{"order":1,"content":"B. 想 (xiǎng)","isCorrect":true},{"order":2,"content":"C. 有 (yǒu)","isCorrect":false},{"order":3,"content":"D. 叫 (jiào)","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk1reviewq017","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. A: 我们___去电影院？  B: 坐出租车去。\nA: Wǒmen ___ qù diànyǐngyuàn?  B: Zuò chūzūchē qù.","payload":{"options":[{"order":0,"content":"A. 什么 (shénme)","isCorrect":false},{"order":1,"content":"B. 哪儿 (nǎr)","isCorrect":false},{"order":2,"content":"C. 怎么 (zěnme)","isCorrect":true},{"order":3,"content":"D. 谁 (shéi)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk1reviewq018","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 我们一起去吃饭___！\nWǒmen yìqǐ qù chī fàn ___!","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 呢 (ne)","isCorrect":false},{"order":2,"content":"C. 的 (de)","isCorrect":false},{"order":3,"content":"D. 吧 (ba)","isCorrect":true}]},"question_order":18,"points":1},
  {"id":"hsk1reviewq019","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 我爸爸___医院工作。\nWǒ bàba ___ yīyuàn gōngzuò.","payload":{"options":[{"order":0,"content":"A. 在 (zài)","isCorrect":true},{"order":1,"content":"B. 是 (shì)","isCorrect":false},{"order":2,"content":"C. 有 (yǒu)","isCorrect":false},{"order":3,"content":"D. 去 (qù)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk1reviewq020","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 你明天___来吗？\nNǐ míngtiān ___ lái ma?","payload":{"options":[{"order":0,"content":"A. 是 (shì)","isCorrect":false},{"order":1,"content":"B. 能 (néng)","isCorrect":true},{"order":2,"content":"C. 有 (yǒu)","isCorrect":false},{"order":3,"content":"D. 在 (zài)","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk1reviewq021","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 21. 桌子上___一个杯子。\nZhuōzi shang ___ yí ge bēizi.","payload":{"options":[{"order":0,"content":"A. 太 (tài)","isCorrect":false},{"order":1,"content":"B. 去 (qù)","isCorrect":false},{"order":2,"content":"C. 有 (yǒu)","isCorrect":true},{"order":3,"content":"D. 要 (yào)","isCorrect":false}]},"question_order":21,"points":1},
  {"id":"hsk1reviewq022","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 22. Câu nào đúng trật tự từ?","payload":{"options":[{"order":0,"content":"A. 我在家明天下午休息。","isCorrect":false},{"order":1,"content":"B. 我休息在家明天下午。","isCorrect":false},{"order":2,"content":"C. 明天下午我休息在家。","isCorrect":false},{"order":3,"content":"D. 我明天下午在家休息。","isCorrect":true}]},"question_order":22,"points":1},
  {"id":"hsk1reviewq023","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 23. 今天是我在北京的___一天。\nJīntiān shì wǒ zài Běijīng de ___ yī tiān.","payload":{"options":[{"order":0,"content":"A. 第 (dì)","isCorrect":true},{"order":1,"content":"B. 个 (gè)","isCorrect":false},{"order":2,"content":"C. 本 (běn)","isCorrect":false},{"order":3,"content":"D. 号 (hào)","isCorrect":false}]},"question_order":23,"points":1},
  {"id":"hsk1reviewq024","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 24. A: 这件衣服___？  B: 很漂亮。\nA: Zhè jiàn yīfu ___?  B: Hěn piàoliang.","payload":{"options":[{"order":0,"content":"A. 怎么 (zěnme)","isCorrect":false},{"order":1,"content":"B. 怎么样 (zěnmeyàng)","isCorrect":true},{"order":2,"content":"C. 什么 (shénme)","isCorrect":false},{"order":3,"content":"D. 哪 (nǎ)","isCorrect":false}]},"question_order":24,"points":1},
  {"id":"hsk1reviewq025","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 25. 你是___是大学生？\nNǐ shì ___ shì dàxuéshēng?","payload":{"options":[{"order":0,"content":"A. 没 (méi)","isCorrect":false},{"order":1,"content":"B. 很 (hěn)","isCorrect":false},{"order":2,"content":"C. 不 (bu)","isCorrect":true},{"order":3,"content":"D. 太 (tài)","isCorrect":false}]},"question_order":25,"points":1},
  {"id":"hsk1reviewq026","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 26. 我哥哥正在开车___。\nWǒ gēge zhèngzài kāichē ___.","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 吧 (ba)","isCorrect":false},{"order":2,"content":"C. 的 (de)","isCorrect":false},{"order":3,"content":"D. 呢 (ne)","isCorrect":true}]},"question_order":26,"points":1},
  {"id":"hsk1reviewq027","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 27. 下雪___！\nXià xuě ___!","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":true},{"order":1,"content":"B. 吗 (ma)","isCorrect":false},{"order":2,"content":"C. 呢 (ne)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":27,"points":1},
  {"id":"hsk1reviewq028","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 28. 今天太热___！\nJīntiān tài rè ___!","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 呢 (ne)","isCorrect":false},{"order":2,"content":"C. 了 (le)","isCorrect":true},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":28,"points":1},
  {"id":"hsk1reviewq029","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 29. 我___坐这儿吗？\nWǒ ___ zuò zhèr ma?","payload":{"options":[{"order":0,"content":"A. 是 (shì)","isCorrect":false},{"order":1,"content":"B. 可以 (kěyǐ)","isCorrect":true},{"order":2,"content":"C. 在 (zài)","isCorrect":false},{"order":3,"content":"D. 有 (yǒu)","isCorrect":false}]},"question_order":29,"points":1},
  {"id":"hsk1reviewq030","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 30. 请___我一杯牛奶。\nQǐng ___ wǒ yì bēi niúnǎi.","payload":{"options":[{"order":0,"content":"A. 在 (zài)","isCorrect":false},{"order":1,"content":"B. 是 (shì)","isCorrect":false},{"order":2,"content":"C. 有 (yǒu)","isCorrect":false},{"order":3,"content":"D. 给 (gěi)","isCorrect":true}]},"question_order":30,"points":1},
  {"id":"hsk1reviewq031","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 31. 我昨天买___一件衣服。\nWǒ zuótiān mǎi ___ yí jiàn yīfu.","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 呢 (ne)","isCorrect":false},{"order":2,"content":"C. 了 (le)","isCorrect":true},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":31,"points":1},
  {"id":"hsk1reviewq032","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 32. 我们___是中学生。\nWǒmen ___ shì zhōngxuéshēng.","payload":{"options":[{"order":0,"content":"A. 都 (dōu)","isCorrect":true},{"order":1,"content":"B. 太 (tài)","isCorrect":false},{"order":2,"content":"C. 很 (hěn)","isCorrect":false},{"order":3,"content":"D. 在 (zài)","isCorrect":false}]},"question_order":32,"points":1},
  {"id":"hsk1reviewq033","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 33. 我喜欢唱歌，___喜欢看书。\nWǒ xǐhuan chàng gē, ___ xǐhuan kàn shū.","payload":{"options":[{"order":0,"content":"A. 都 (dōu)","isCorrect":false},{"order":1,"content":"B. 也 (yě)","isCorrect":true},{"order":2,"content":"C. 太 (tài)","isCorrect":false},{"order":3,"content":"D. 了 (le)","isCorrect":false}]},"question_order":33,"points":1},
  {"id":"hsk1reviewq034","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 34. A: 谢谢你！(Xièxie nǐ!)  B: ____","payload":{"options":[{"order":0,"content":"A. 对不起 (duìbuqǐ)","isCorrect":false},{"order":1,"content":"B. 没关系 (méi guānxi)","isCorrect":false},{"order":2,"content":"C. 再见 (zàijiàn)","isCorrect":false},{"order":3,"content":"D. 不客气 (bú kèqi)","isCorrect":true}]},"question_order":34,"points":1},
  {"id":"hsk1reviewq035","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 35. 我叫安妮，是法国人。我在中国学习汉语。\n(Wǒ jiào Ānnī, shì Fǎguó rén. Wǒ zài Zhōngguó xuéxí Hànyǔ.)\n★ 安妮是哪国人？(Ānnī shì nǎ guó rén?)","payload":{"options":[{"order":0,"content":"A. 中国人 (Zhōngguó rén)","isCorrect":false},{"order":1,"content":"B. 法国人 (Fǎguó rén)","isCorrect":true},{"order":2,"content":"C. 泰国人 (Tàiguó rén)","isCorrect":false}]},"question_order":35,"points":1},
  {"id":"hsk1reviewq036","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 36. 现在十二点，我们去吃午饭吧。\n(Xiànzài shí'èr diǎn, wǒmen qù chī wǔfàn ba.)\n★ 现在几点？(Xiànzài jǐ diǎn?)","payload":{"options":[{"order":0,"content":"A. 十点 (shí diǎn)","isCorrect":false},{"order":1,"content":"B. 两点 (liǎng diǎn)","isCorrect":false},{"order":2,"content":"C. 十二点 (shí'èr diǎn)","isCorrect":true}]},"question_order":36,"points":1},
  {"id":"hsk1reviewq037","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 37. 这儿的苹果真便宜，五块钱三个。\n(Zhèr de píngguǒ zhēn piányi, wǔ kuài qián sān ge.)\n★ 这儿的苹果怎么样？(Zhèr de píngguǒ zěnmeyàng?)","payload":{"options":[{"order":0,"content":"A. 很便宜 (hěn piányi)","isCorrect":true},{"order":1,"content":"B. 很贵 (hěn guì)","isCorrect":false},{"order":2,"content":"C. 不好吃 (bù hǎochī)","isCorrect":false}]},"question_order":37,"points":1},
  {"id":"hsk1reviewq038","section_id":"hsk1reviews01","question_type":"SINGLE_CHOICE","prompt":"Câu 38. 昨天下雨了，今天下雪了，天气太冷了。\n(Zuótiān xià yǔ le, jīntiān xià xuě le, tiānqì tài lěng le.)\n★ 今天天气怎么样？(Jīntiān tiānqì zěnmeyàng?)","payload":{"options":[{"order":0,"content":"A. 很热 (hěn rè)","isCorrect":false},{"order":1,"content":"B. 很冷 (hěn lěng)","isCorrect":true},{"order":2,"content":"C. 下雨了 (xià yǔ le)","isCorrect":false}]},"question_order":38,"points":1},
  {"id":"hsk1reviewq039","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 39. Sắp xếp thành câu: 我 (wǒ) / 学生 (xuéshēng) / 是 (shì) / 不 (bú)","payload":{"orderedTokens":["我","不","是","学生"]},"question_order":1,"points":1},
  {"id":"hsk1reviewq040","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 40. Sắp xếp thành câu: 你 (nǐ) / 几 (jǐ) / 有 (yǒu) / 哥哥 (gēge) / 个 (ge)","payload":{"orderedTokens":["你","有","几个","哥哥"]},"question_order":2,"points":1},
  {"id":"hsk1reviewq041","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 41. Sắp xếp thành câu: 买 (mǎi) / 我 (wǒ) / 去 (qù) / 想 (xiǎng) / 超市 (chāoshì) / 东西 (dōngxi)","payload":{"orderedTokens":["我","想","去","超市","买","东西"]},"question_order":3,"points":1},
  {"id":"hsk1reviewq042","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 42. Sắp xếp thành câu: 坐 (zuò) / 我们 (wǒmen) / 去 (qù) / 出租车 (chūzūchē) / 吧 (ba)","payload":{"orderedTokens":["我们","坐","出租车","去","吧"]},"question_order":4,"points":1},
  {"id":"hsk1reviewq043","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 43. Sắp xếp thành câu: 在 (zài) / 我妈妈 (wǒ māma) / 工作 (gōngzuò) / 学校 (xuéxiào)","payload":{"orderedTokens":["我妈妈","在","学校","工作"]},"question_order":5,"points":1},
  {"id":"hsk1reviewq044","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 44. Sắp xếp thành câu: 前边 (qiánbian) / 一个 (yí ge) / 有 (yǒu) / 我家 (wǒ jiā) / 书店 (shūdiàn)","payload":{"orderedTokens":["我家","前边","有","一个","书店"]},"question_order":6,"points":1},
  {"id":"hsk1reviewq045","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 45. Sắp xếp thành câu: 很 (hěn) / 这件衣服 (zhè jiàn yīfu) / 漂亮 (piàoliang)","payload":{"orderedTokens":["这件衣服","很","漂亮"]},"question_order":7,"points":1},
  {"id":"hsk1reviewq046","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 46. Sắp xếp thành câu: 是不是 (shì bu shì) / 他 (tā) / 医生 (yīshēng)","payload":{"orderedTokens":["他","是不是","医生"]},"question_order":8,"points":1},
  {"id":"hsk1reviewq047","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 47. Sắp xếp thành câu: 正在 (zhèngzài) / 呢 (ne) / 爸爸 (bàba) / 睡觉 (shuìjiào)","payload":{"orderedTokens":["爸爸","正在","睡觉","呢"]},"question_order":9,"points":1},
  {"id":"hsk1reviewq048","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 48. Sắp xếp thành câu: 了 (le) / 太 (tài) / 今天 (jīntiān) / 热 (rè)","payload":{"orderedTokens":["今天","太","热","了"]},"question_order":10,"points":1},
  {"id":"hsk1reviewq049","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 49. Sắp xếp thành câu: 我 (wǒ) / 一杯茶 (yì bēi chá) / 给 (gěi) / 请 (qǐng)","payload":{"orderedTokens":["请","给","我","一杯茶"]},"question_order":11,"points":1},
  {"id":"hsk1reviewq050","section_id":"hsk1reviews02","question_type":"ORDERING","prompt":"Câu 50. Sắp xếp thành câu: 都 (dōu) / 我们 (wǒmen) / 喜欢 (xǐhuan) / 汉语 (Hànyǔ) / 学 (xué)","payload":{"orderedTokens":["我们","都","喜欢","学","汉语"]},"question_order":12,"points":1},
  {"id":"hsk1reviewq051","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 51. 认识你很高兴，我叫李文。\n(Rènshi nǐ hěn gāoxìng, wǒ jiào Lǐ Wén.)","payload":{"answerKey":"Rất vui được làm quen với bạn, tôi tên là Lý Văn."},"question_order":1,"points":1},
  {"id":"hsk1reviewq052","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 52. 你家有几口人？\n(Nǐ jiā yǒu jǐ kǒu rén?)","payload":{"answerKey":"Nhà bạn có mấy người?"},"question_order":2,"points":1},
  {"id":"hsk1reviewq053","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 53. 我想坐出租车去西安饭店。\n(Wǒ xiǎng zuò chūzūchē qù Xī'ān Fàndiàn.)","payload":{"answerKey":"Tôi muốn đi taxi đến khách sạn Tây An."},"question_order":3,"points":1},
  {"id":"hsk1reviewq054","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 54. 现在下午三点二十分。\n(Xiànzài xiàwǔ sān diǎn èrshí fēn.)","payload":{"answerKey":"Bây giờ là 3 giờ 20 phút chiều."},"question_order":4,"points":1},
  {"id":"hsk1reviewq055","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 55. 我的手机在桌子上。\n(Wǒ de shǒujī zài zhuōzi shang.)","payload":{"answerKey":"Điện thoại của tôi ở trên bàn."},"question_order":5,"points":1},
  {"id":"hsk1reviewq056","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 56. 这些水果多少钱？\n(Zhèxiē shuǐguǒ duōshao qián?)","payload":{"answerKey":"Những hoa quả này bao nhiêu tiền?"},"question_order":6,"points":1},
  {"id":"hsk1reviewq057","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 57. 我弟弟正在读大学。\n(Wǒ dìdi zhèngzài dú dàxué.)","payload":{"answerKey":"Em trai tôi đang học đại học."},"question_order":7,"points":1},
  {"id":"hsk1reviewq058","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 58. 昨天下雨了，今天有点儿冷。\n(Zuótiān xià yǔ le, jīntiān yǒudiǎnr lěng.)","payload":{"answerKey":"Hôm qua trời mưa, hôm nay hơi lạnh."},"question_order":8,"points":1},
  {"id":"hsk1reviewq059","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 59. 先生，您要喝茶吗？\n(Xiānsheng, nín yào hē chá ma?)","payload":{"answerKey":"Thưa ông, ông có muốn uống trà không?"},"question_order":9,"points":1},
  {"id":"hsk1reviewq060","section_id":"hsk1reviews03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 60. 我会说汉语，还会写汉字。\n(Wǒ huì shuō Hànyǔ, hái huì xiě Hànzì.)","payload":{"answerKey":"Tôi biết nói tiếng Trung, còn biết viết chữ Hán."},"question_order":10,"points":1},
  {"id":"hsk1reviewq061","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 61. Tôi là người Việt Nam, tôi là học sinh.","payload":{"answerKey":"我是越南人，我是学生。"},"question_order":1,"points":1},
  {"id":"hsk1reviewq062","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 62. Năm nay em gái tôi 10 tuổi.","payload":{"answerKey":"我妹妹今年十岁。"},"question_order":2,"points":1},
  {"id":"hsk1reviewq063","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 63. Hôm nay là thứ Bảy, ngày 15 tháng 12.","payload":{"answerKey":"今天十二月十五号，星期六。"},"question_order":3,"points":1},
  {"id":"hsk1reviewq064","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 64. Tôi muốn đi bệnh viện khám bệnh.","payload":{"answerKey":"我想去医院看病。"},"question_order":4,"points":1},
  {"id":"hsk1reviewq065","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 65. Ngày mai tôi nghỉ ngơi ở nhà.","payload":{"answerKey":"我明天在家休息。"},"question_order":5,"points":1},
  {"id":"hsk1reviewq066","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 66. Cái áo này rất rẻ.","payload":{"answerKey":"这件衣服很便宜。"},"question_order":6,"points":1},
  {"id":"hsk1reviewq067","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 67. Bạn có phải là giáo viên không? (dùng câu hỏi chính phản)","payload":{"answerKey":"你是不是老师？"},"question_order":7,"points":1},
  {"id":"hsk1reviewq068","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 68. Hôm qua tuyết rơi rồi.","payload":{"answerKey":"昨天下雪了。"},"question_order":8,"points":1},
  {"id":"hsk1reviewq069","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 69. Tôi có thể xem một chút không?","payload":{"answerKey":"我可以看一下吗？"},"question_order":9,"points":1},
  {"id":"hsk1reviewq070","section_id":"hsk1reviews04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 70. Chúng tôi đều thích uống trà.","payload":{"answerKey":"我们都喜欢喝茶。"},"question_order":10,"points":1},
  {"id":"hsk1reviewq071","section_id":"hsk1reviews05","question_type":"TRUE_FALSE","prompt":"Câu 71. 大卫是中国人。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk1reviewq072","section_id":"hsk1reviews05","question_type":"TRUE_FALSE","prompt":"Câu 72. 大卫住在学校里。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk1reviewq073","section_id":"hsk1reviews05","question_type":"TRUE_FALSE","prompt":"Câu 73. 大卫下午四点下课。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk1reviewq074","section_id":"hsk1reviews05","question_type":"SINGLE_CHOICE","prompt":"Câu 74. 大卫今年多少岁？(Dàwèi jīnnián duōshao suì?)","payload":{"options":[{"order":0,"content":"A. 十八岁 (shíbā suì)","isCorrect":false},{"order":1,"content":"B. 二十岁 (èrshí suì)","isCorrect":true},{"order":2,"content":"C. 二十二岁 (èrshí'èr suì)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk1reviewq075","section_id":"hsk1reviews05","question_type":"SINGLE_CHOICE","prompt":"Câu 75. 大卫在哪儿吃午饭？(Dàwèi zài nǎr chī wǔfàn?)","payload":{"options":[{"order":0,"content":"A. 学校 (xuéxiào)","isCorrect":true},{"order":1,"content":"B. 饭店 (fàndiàn)","isCorrect":false},{"order":2,"content":"C. 朋友家 (péngyou jiā)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk1reviewq076","section_id":"hsk1reviews05","question_type":"SINGLE_CHOICE","prompt":"Câu 76. 晚上大卫做什么？(Wǎnshang Dàwèi zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 看电影 (kàn diànyǐng)","isCorrect":false},{"order":1,"content":"B. 学习汉语 (xuéxí Hànyǔ)","isCorrect":true},{"order":2,"content":"C. 唱歌 (chàng gē)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk1reviewq077","section_id":"hsk1reviews05","question_type":"TRUE_FALSE","prompt":"Câu 77. 他们坐火车去商店。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":7,"points":1},
  {"id":"hsk1reviewq078","section_id":"hsk1reviews05","question_type":"TRUE_FALSE","prompt":"Câu 78. 妈妈买了两件衣服。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk1reviewq079","section_id":"hsk1reviews05","question_type":"TRUE_FALSE","prompt":"Câu 79. 下午天气很热。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":9,"points":1},
  {"id":"hsk1reviewq080","section_id":"hsk1reviews05","question_type":"SINGLE_CHOICE","prompt":"Câu 80. 杯子多少钱？(Bēizi duōshao qián?)","payload":{"options":[{"order":0,"content":"A. 五块 (wǔ kuài)","isCorrect":false},{"order":1,"content":"B. 十五块 (shíwǔ kuài)","isCorrect":false},{"order":2,"content":"C. 五十块 (wǔshí kuài)","isCorrect":true}]},"question_order":10,"points":1},
  {"id":"hsk1reviewq081","section_id":"hsk1reviews05","question_type":"SINGLE_CHOICE","prompt":"Câu 81. 中午他们吃了什么？(Zhōngwǔ tāmen chīle shénme?)","payload":{"options":[{"order":0,"content":"A. 饺子 (jiǎozi)","isCorrect":true},{"order":1,"content":"B. 包子 (bāozi)","isCorrect":false},{"order":2,"content":"C. 面条儿 (miàntiáor)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk1reviewq082","section_id":"hsk1reviews05","question_type":"SINGLE_CHOICE","prompt":"Câu 82. 他们几点回家？(Tāmen jǐ diǎn huí jiā?)","payload":{"options":[{"order":0,"content":"A. 两点 (liǎng diǎn)","isCorrect":false},{"order":1,"content":"B. 三点 (sān diǎn)","isCorrect":true},{"order":2,"content":"C. 四点 (sì diǎn)","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk1reviewq083","section_id":"hsk1reviews06","question_type":"PINYIN_FILL","prompt":"Câu 83. Nǐ ( hǎo )! Wǒ jiào Lǐ Wén.\n你（..........）！我叫李文。","payload":{"answerKey":"好","pinyinHint":"hǎo"},"question_order":1,"points":1},
  {"id":"hsk1reviewq084","section_id":"hsk1reviews06","question_type":"PINYIN_FILL","prompt":"Câu 84. Wǒ jiā yǒu sì kǒu ( rén ).\n我家有四口（..........）。","payload":{"answerKey":"人","pinyinHint":"rén"},"question_order":2,"points":1},
  {"id":"hsk1reviewq085","section_id":"hsk1reviews06","question_type":"PINYIN_FILL","prompt":"Câu 85. Wǒ xiǎng qù chāo ( shì ) mǎi dōngxi.\n我想去超（..........）买东西。","payload":{"answerKey":"市","pinyinHint":"shì"},"question_order":3,"points":1},
  {"id":"hsk1reviewq086","section_id":"hsk1reviews06","question_type":"PINYIN_FILL","prompt":"Câu 86. Xiànzài shí ( diǎn ) bàn.\n现在十（..........）半。","payload":{"answerKey":"点","pinyinHint":"diǎn"},"question_order":4,"points":1},
  {"id":"hsk1reviewq087","section_id":"hsk1reviews06","question_type":"PINYIN_FILL","prompt":"Câu 87. Zhè jiàn yī ( fu ) duōshao qián?\n这件衣（..........）多少钱？","payload":{"answerKey":"服","pinyinHint":"fu"},"question_order":5,"points":1},
  {"id":"hsk1reviewq088","section_id":"hsk1reviews06","question_type":"PINYIN_FILL","prompt":"Câu 88. Wǒ gēge zhèngzài kāi ( chē ) ne.\n我哥哥正在开（..........）呢。","payload":{"answerKey":"车","pinyinHint":"chē"},"question_order":6,"points":1},
  {"id":"hsk1reviewq089","section_id":"hsk1reviews06","question_type":"PINYIN_FILL","prompt":"Câu 89. Zuótiān xià ( yǔ ) le.\n昨天下（..........）了。","payload":{"answerKey":"雨","pinyinHint":"yǔ"},"question_order":7,"points":1},
  {"id":"hsk1reviewq090","section_id":"hsk1reviews07","question_type":"ESSAY","prompt":"Câu 90. Viết một đoạn văn khoảng 40–60 chữ Hán giới thiệu bản thân và một ngày của bạn.\nGợi ý dùng: 叫、是、有、……点、在、会、都、还、喜欢","payload":{"rubric":"Viết đoạn văn khoảng 40–60 chữ Hán giới thiệu bản thân và một ngày của bạn. Nội dung đủ ý (3 điểm), dùng đúng ít nhất 3 từ/cấu trúc gợi ý (4 điểm), chữ Hán viết đúng (3 điểm); mỗi lỗi ngữ pháp hoặc chữ sai trừ 0,5 điểm. Bài viết mẫu tham khảo: 我叫阿安，是越南人，今年十八岁，是中学生。我家有四口人。我早上七点起床，八点去学校上课。中午我在学校吃饭，下午五点下课。晚上我在家学习汉语，还看电视。我很喜欢学汉语。"},"question_order":1,"points":1}
]$questions$::jsonb) AS question(
  id TEXT,
  section_id TEXT,
  question_type TEXT,
  prompt TEXT,
  payload JSONB,
  question_order INTEGER,
  points DOUBLE PRECISION
);

DO $verify$
DECLARE
  v_actual INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER
  INTO v_actual
  FROM "CourseAssessment"
  WHERE "id" IN (
    'hsk1stage1assessment20261222',
    'hsk1stage2assessment20261222',
    'hsk1stage3assessment20261222',
    'hsk1reviewassessment20261222'
  );
  IF v_actual <> 4 THEN
    RAISE EXCEPTION 'Expected 4 HSK 1 assessments, found %', v_actual;
  END IF;

  SELECT COUNT(*)::INTEGER
  INTO v_actual
  FROM "CourseAssessmentQuestion" question
  JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
  WHERE section."assessmentId" IN (
    'hsk1stage1assessment20261222',
    'hsk1stage2assessment20261222',
    'hsk1stage3assessment20261222',
    'hsk1reviewassessment20261222'
  );
  IF v_actual <> 240 THEN
    RAISE EXCEPTION 'Expected 240 HSK 1 questions, found %', v_actual;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" IN (
      'hsk1stage1assessment20261222',
      'hsk1stage2assessment20261222',
      'hsk1stage3assessment20261222',
      'hsk1reviewassessment20261222'
    )
    GROUP BY section."assessmentId"
    HAVING COUNT(*) <> CASE section."assessmentId"
      WHEN 'hsk1reviewassessment20261222' THEN 90
      ELSE 50
    END
  ) THEN
    RAISE EXCEPTION 'An HSK 1 assessment has an unexpected question count';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" IN (
      'hsk1stage1assessment20261222',
      'hsk1stage2assessment20261222',
      'hsk1stage3assessment20261222',
      'hsk1reviewassessment20261222'
    )
    AND ((
      question."type" IN ('SINGLE_CHOICE', 'TRUE_FALSE')
      AND (
        jsonb_array_length(COALESCE(question."payload"->'options', '[]'::jsonb)) < 2
        OR (
          SELECT COUNT(*)
          FROM jsonb_array_elements(COALESCE(question."payload"->'options', '[]'::jsonb)) AS choice_row(item)
          WHERE (choice_row.item->>'isCorrect')::BOOLEAN
        ) <> 1
      )
    )
    OR (
      question."type" = 'ORDERING'
      AND jsonb_array_length(COALESCE(question."payload"->'orderedTokens', '[]'::jsonb)) < 2
    )
    OR (
      question."type" = 'PINYIN_FILL'
      AND (COALESCE(question."payload"->>'answerKey', '') = '' OR COALESCE(question."payload"->>'pinyinHint', '') = '')
    )
    OR (
      question."type" = 'ESSAY'
      AND COALESCE(question."payload"->>'rubric', '') = ''
    )
    OR (
      question."type" IN ('TRANSLATION_ZH_VI', 'TRANSLATION_VI_ZH')
      AND COALESCE(question."payload"->>'answerKey', '') = ''
    ))
  ) THEN
    RAISE EXCEPTION 'An HSK 1 question payload is incomplete or has an invalid answer key';
  END IF;
END
$verify$;
