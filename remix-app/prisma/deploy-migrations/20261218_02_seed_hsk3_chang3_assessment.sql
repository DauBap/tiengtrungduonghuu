DO $seed$
DECLARE
  v_course_id TEXT;
  v_course_count INTEGER;
  v_order INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER, MIN("id")
  INTO v_course_count, v_course_id
  FROM "Course"
  WHERE "code" = 'HSK3-3.0';

  IF v_course_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one HSK3-3.0 course, found %', v_course_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "CourseAssessment"
    WHERE "id" = 'hsk3c3assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 3 – Chặng 3 (Bài 13–18)')
  ) THEN
    RAISE EXCEPTION 'HSK 3 Chặng 3 assessment already exists; refusing to duplicate it';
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
  VALUES (
    'hsk3c3assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 3 – Chặng 3 (Bài 13–18)',
    $description$50 câu · 60 phút. Phạm vi: Bài 13–18, Giáo trình New HSK 3 (新HSK教程3), dùng thêm từ bài 1–12 và HSK 1–2.

Ngữ pháp: ……的话，就……; câu chữ 把; 一边……一边……; câu bị động 被; 先……再/然后……; ×什么（啊）; 根据; số lượng lặp lại; 在……看来; 不一会儿; 一会儿……一会儿……; 关于; 一般来说; 向; 不是……吗; 只有……才……; cách nói số ước lượng; 刚才/刚刚; 只要……就……; 从……起.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk3c3s01', 'hsk3c3assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk3c3s02', 'hsk3c3assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk3c3s03', 'hsk3c3assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Đáp án trong tài liệu là đáp án tham khảo.', NULL, 3),
  ('hsk3c3s04', 'hsk3c3assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Đáp án trong tài liệu là đáp án tham khảo.', NULL, 4),
  ('hsk3c3s05', 'hsk3c3assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$我的新邻居是一对英国夫妻，他们来中国两年多了。他们对中国文化很感兴趣，常常向我了解中国的节日。今年春节，我请他们来我家做客。我们先一起包饺子，然后一边吃饭一边聊天儿。他们说，在英国过新年的时候，大家一般会去朋友家参加晚会。吃完饭，他们送给我一张画，是他们自己画的，画得很好看。我觉得，有这样的邻居真好！

Pinyin:
Wǒ de xīn línjū shì yí duì Yīngguó fūqī, tāmen lái Zhōngguó liǎng nián duō le. Tāmen duì Zhōngguó wénhuà hěn gǎn xìngqù, chángcháng xiàng wǒ liǎojiě Zhōngguó de jiérì. Jīnnián Chūnjié, wǒ qǐng tāmen lái wǒ jiā zuòkè. Wǒmen xiān yìqǐ bāo jiǎozi, ránhòu yìbiān chī fàn yìbiān liáotiānr. Tāmen shuō, zài Yīngguó guò xīnnián de shíhou, dàjiā yìbān huì qù péngyou jiā cānjiā wǎnhuì. Chīwán fàn, tāmen sòng gěi wǒ yì zhāng huà, shì tāmen zìjǐ huà de, huà de hěn hǎokàn. Wǒ juéde, yǒu zhèyàng de línjū zhēn hǎo!$stimulus$, 5),
  ('hsk3c3s06', 'hsk3c3assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk3c3s07', 'hsk3c3assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk3c3q001","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “邻居” là:","payload":{"options":[{"order":0,"content":"A. línjū","isCorrect":true},{"order":1,"content":"B. línjù","isCorrect":false},{"order":2,"content":"C. lǐnjū","isCorrect":false},{"order":3,"content":"D. língjū","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk3c3q002","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Nghĩa của từ “相信” (xiāngxìn) là:","payload":{"options":[{"order":0,"content":"A. Hy vọng","isCorrect":false},{"order":1,"content":"B. Tin tưởng","isCorrect":true},{"order":2,"content":"C. Quyết định","isCorrect":false},{"order":3,"content":"D. Đồng ý","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk3c3q003","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “thư viện”?","payload":{"options":[{"order":0,"content":"A. 体育馆 (tǐyùguǎn)","isCorrect":false},{"order":1,"content":"B. 办公室 (bàngōngshì)","isCorrect":false},{"order":2,"content":"C. 图书馆 (túshūguǎn)","isCorrect":true},{"order":3,"content":"D. 动物园 (dòngwùyuán)","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk3c3q004","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “kiên trì”?","payload":{"options":[{"order":0,"content":"A. 努力 (nǔlì)","isCorrect":false},{"order":1,"content":"B. 完成 (wánchéng)","isCorrect":false},{"order":2,"content":"C. 发展 (fāzhǎn)","isCorrect":false},{"order":3,"content":"D. 坚持 (jiānchí)","isCorrect":true}]},"question_order":4,"points":1},
  {"id":"hsk3c3q005","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. ___你有时间的话，就来我家做客吧。\n___ nǐ yǒu shíjiān dehuà, jiù lái wǒ jiā zuòkè ba.","payload":{"options":[{"order":0,"content":"A. 虽然 (suīrán)","isCorrect":false},{"order":1,"content":"B. 如果 (rúguǒ)","isCorrect":true},{"order":2,"content":"C. 因为 (yīnwèi)","isCorrect":false},{"order":3,"content":"D. 只有 (zhǐyǒu)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk3c3q006","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 他一边吃饭，___看电视。\nTā yìbiān chī fàn, ___ kàn diànshì.","payload":{"options":[{"order":0,"content":"A. 又 (yòu)","isCorrect":false},{"order":1,"content":"B. 也 (yě)","isCorrect":false},{"order":2,"content":"C. 一边 (yìbiān)","isCorrect":true},{"order":3,"content":"D. 就 (jiù)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk3c3q007","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 我的自行车___别人骑走了。\nWǒ de zìxíngchē ___ biérén qízǒu le.","payload":{"options":[{"order":0,"content":"A. 把 (bǎ)","isCorrect":false},{"order":1,"content":"B. 向 (xiàng)","isCorrect":false},{"order":2,"content":"C. 比 (bǐ)","isCorrect":false},{"order":3,"content":"D. 被 (bèi)","isCorrect":true}]},"question_order":7,"points":1},
  {"id":"hsk3c3q008","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. 我们先吃饭，___去看电影。\nWǒmen xiān chī fàn, ___ qù kàn diànyǐng.","payload":{"options":[{"order":0,"content":"A. 然后 (ránhòu)","isCorrect":true},{"order":1,"content":"B. 以前 (yǐqián)","isCorrect":false},{"order":2,"content":"C. 但是 (dànshì)","isCorrect":false},{"order":3,"content":"D. 所以 (suǒyǐ)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk3c3q009","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. A: 你太聪明了！\nB: 聪明___啊，我只是很努力。\nA: Nǐ tài cōngming le! B: Cōngming ___ a, wǒ zhǐshì hěn nǔlì.","payload":{"options":[{"order":0,"content":"A. 怎么 (zěnme)","isCorrect":false},{"order":1,"content":"B. 什么 (shénme)","isCorrect":true},{"order":2,"content":"C. 哪 (nǎ)","isCorrect":false},{"order":3,"content":"D. 谁 (shéi)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk3c3q010","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. ___医生的要求，他每天都要吃药。\n___ yīshēng de yāoqiú, tā měi tiān dōu yào chī yào.","payload":{"options":[{"order":0,"content":"A. 关于 (guānyú)","isCorrect":false},{"order":1,"content":"B. 向 (xiàng)","isCorrect":false},{"order":2,"content":"C. 根据 (gēnjù)","isCorrect":true},{"order":3,"content":"D. 为了 (wèile)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk3c3q011","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 同学们一个___个地走进了教室。\nTóngxuémen yí ge ___ ge de zǒu jìnle jiàoshì.","payload":{"options":[{"order":0,"content":"A. 两 (liǎng)","isCorrect":false},{"order":1,"content":"B. 每 (měi)","isCorrect":false},{"order":2,"content":"C. 个 (gè)","isCorrect":false},{"order":3,"content":"D. 一 (yí)","isCorrect":true}]},"question_order":11,"points":1},
  {"id":"hsk3c3q012","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. ___我看来，这个办法很好。\n___ wǒ kànlái, zhège bànfǎ hěn hǎo.","payload":{"options":[{"order":0,"content":"A. 在 (zài)","isCorrect":true},{"order":1,"content":"B. 对 (duì)","isCorrect":false},{"order":2,"content":"C. 从 (cóng)","isCorrect":false},{"order":3,"content":"D. 向 (xiàng)","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk3c3q013","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 这几天的天气一会儿冷，___热。\nZhè jǐ tiān de tiānqì yíhuìr lěng, ___ rè.","payload":{"options":[{"order":0,"content":"A. 一边 (yìbiān)","isCorrect":false},{"order":1,"content":"B. 一会儿 (yíhuìr)","isCorrect":true},{"order":2,"content":"C. 又 (yòu)","isCorrect":false},{"order":3,"content":"D. 也 (yě)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk3c3q014","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 我看过很多___大熊猫的书。\nWǒ kànguo hěn duō ___ dàxióngmāo de shū.","payload":{"options":[{"order":0,"content":"A. 根据 (gēnjù)","isCorrect":false},{"order":1,"content":"B. 对 (duì)","isCorrect":false},{"order":2,"content":"C. 关于 (guānyú)","isCorrect":true},{"order":3,"content":"D. 向 (xiàng)","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk3c3q015","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 我们要多___认真的人学习。\nWǒmen yào duō ___ rènzhēn de rén xuéxí.","payload":{"options":[{"order":0,"content":"A. 对 (duì)","isCorrect":false},{"order":1,"content":"B. 把 (bǎ)","isCorrect":false},{"order":2,"content":"C. 被 (bèi)","isCorrect":false},{"order":3,"content":"D. 向 (xiàng)","isCorrect":true}]},"question_order":15,"points":1},
  {"id":"hsk3c3q016","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 你不是去过北京___？怎么说没去过？\nNǐ bú shì qùguo Běijīng ___? Zěnme shuō méi qùguo?","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":true},{"order":1,"content":"B. 呢 (ne)","isCorrect":false},{"order":2,"content":"C. 吧 (ba)","isCorrect":false},{"order":3,"content":"D. 了 (le)","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk3c3q017","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. ___多练习，才能说好汉语。\n___ duō liànxí, cái néng shuōhǎo Hànyǔ.","payload":{"options":[{"order":0,"content":"A. 只要 (zhǐyào)","isCorrect":false},{"order":1,"content":"B. 只有 (zhǐyǒu)","isCorrect":true},{"order":2,"content":"C. 如果 (rúguǒ)","isCorrect":false},{"order":3,"content":"D. 虽然 (suīrán)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk3c3q018","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 只要你努力，___能学好汉语。\nZhǐyào nǐ nǔlì, ___ néng xuéhǎo Hànyǔ.","payload":{"options":[{"order":0,"content":"A. 才 (cái)","isCorrect":false},{"order":1,"content":"B. 都 (dōu)","isCorrect":false},{"order":2,"content":"C. 就 (jiù)","isCorrect":true},{"order":3,"content":"D. 还 (hái)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk3c3q019","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 我___到家五分钟。\nWǒ ___ dào jiā wǔ fēnzhōng.","payload":{"options":[{"order":0,"content":"A. 刚才 (gāngcái)","isCorrect":false},{"order":1,"content":"B. 刚 (gāng)","isCorrect":true},{"order":2,"content":"C. 已经 (yǐjīng)","isCorrect":false},{"order":3,"content":"D. 以前 (yǐqián)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk3c3q020","section_id":"hsk3c3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 从明天___，我要每天早上跑步。\nCóng míngtiān ___, wǒ yào měi tiān zǎoshang pǎobù.","payload":{"options":[{"order":0,"content":"A. 来 (lái)","isCorrect":false},{"order":1,"content":"B. 去 (qù)","isCorrect":false},{"order":2,"content":"C. 上 (shàng)","isCorrect":false},{"order":3,"content":"D. 起 (qǐ)","isCorrect":true}]},"question_order":20,"points":1},
  {"id":"hsk3c3q021","section_id":"hsk3c3s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 的话 (dehuà) / 有时间 (yǒu shíjiān) / 你 (nǐ) / 就 (jiù) / 来我家吧 (lái wǒ jiā ba)","payload":{"orderedTokens":["你","有时间","的话","就","来我家吧"]},"question_order":1,"points":1},
  {"id":"hsk3c3q022","section_id":"hsk3c3s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 一边 (yìbiān) / 一边 (yìbiān) / 他们 (tāmen) / 走 (zǒu) / 聊天儿 (liáotiānr)","payload":{"orderedTokens":["他们","一边","走","一边","聊天儿"]},"question_order":2,"points":1},
  {"id":"hsk3c3q023","section_id":"hsk3c3s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 被 (bèi) / 借走了 (jièzǒu le) / 那本书 (nà běn shū) / 别人 (biérén)","payload":{"orderedTokens":["那本书","被","别人","借走了"]},"question_order":3,"points":1},
  {"id":"hsk3c3q024","section_id":"hsk3c3s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 先 (xiān) / 再 (zài) / 我们 (wǒmen) / 吃饭 (chī fàn) / 看电影 (kàn diànyǐng)","payload":{"orderedTokens":["我们","先","吃饭","再","看电影"]},"question_order":4,"points":1},
  {"id":"hsk3c3q025","section_id":"hsk3c3s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 关于 (guānyú) / 我 (wǒ) / 大熊猫的书 (dàxióngmāo de shū) / 喜欢看 (xǐhuan kàn)","payload":{"orderedTokens":["我","喜欢看","关于大熊猫的书"]},"question_order":5,"points":1},
  {"id":"hsk3c3q026","section_id":"hsk3c3s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 向 (xiàng) / 他 (tā) / 学习 (xuéxí) / 我们 (wǒmen) / 要 (yào)","payload":{"orderedTokens":["我们","要","向","他","学习"]},"question_order":6,"points":1},
  {"id":"hsk3c3q027","section_id":"hsk3c3s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 只有 (zhǐyǒu) / 才 (cái) / 多练习 (duō liànxí) / 能说好汉语 (néng shuōhǎo Hànyǔ)","payload":{"orderedTokens":["只有","多练习","才","能说好汉语"]},"question_order":7,"points":1},
  {"id":"hsk3c3q028","section_id":"hsk3c3s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 起 (qǐ) / 从 (cóng) / 我 (wǒ) / 今天 (jīntiān) / 要坚持跑步 (yào jiānchí pǎobù)","payload":{"orderedTokens":["从","今天","起","我","要坚持跑步"]},"question_order":8,"points":1},
  {"id":"hsk3c3q029","section_id":"hsk3c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 我的新邻居来自英国，他对中国文化很感兴趣。\n(Wǒ de xīn línjū láizì Yīngguó, tā duì Zhōngguó wénhuà hěn gǎn xìngqù.)","payload":{"answerKey":"Hàng xóm mới của tôi đến từ Anh, anh ấy rất hứng thú với văn hóa Trung Quốc."},"question_order":1,"points":1},
  {"id":"hsk3c3q030","section_id":"hsk3c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 我们先去图书馆还书，然后去吃饭吧。\n(Wǒmen xiān qù túshūguǎn huán shū, ránhòu qù chī fàn ba.)","payload":{"answerKey":"Chúng ta đến thư viện trả sách trước, sau đó đi ăn cơm nhé."},"question_order":2,"points":1},
  {"id":"hsk3c3q031","section_id":"hsk3c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 一般来说，南方的冬天没有北方那么冷。\n(Yìbān lái shuō, nánfāng de dōngtiān méiyǒu běifāng nàme lěng.)","payload":{"answerKey":"Nói chung, mùa đông ở miền Nam không lạnh bằng miền Bắc."},"question_order":3,"points":1},
  {"id":"hsk3c3q032","section_id":"hsk3c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 你不是说今天要来吗？怎么还没来？\n(Nǐ bú shì shuō jīntiān yào lái ma? Zěnme hái méi lái?)","payload":{"answerKey":"Chẳng phải bạn nói hôm nay sẽ đến sao? Sao vẫn chưa đến?"},"question_order":4,"points":1},
  {"id":"hsk3c3q033","section_id":"hsk3c3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 只要你坚持下去，就一定能学好。\n(Zhǐyào nǐ jiānchí xiaqu, jiù yídìng néng xuéhǎo.)","payload":{"answerKey":"Chỉ cần bạn kiên trì, nhất định sẽ học tốt."},"question_order":5,"points":1},
  {"id":"hsk3c3q034","section_id":"hsk3c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Cuốn từ điển của tôi bị người khác mượn mất rồi.","payload":{"answerKey":"我的词典被别人借走了。"},"question_order":1,"points":1},
  {"id":"hsk3c3q035","section_id":"hsk3c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Anh ấy vừa ăn cơm vừa nghe nhạc.","payload":{"answerKey":"他一边吃饭一边听音乐。"},"question_order":2,"points":1},
  {"id":"hsk3c3q036","section_id":"hsk3c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Theo tôi thấy, cách này rất tốt.","payload":{"answerKey":"在我看来，这个办法很好。"},"question_order":3,"points":1},
  {"id":"hsk3c3q037","section_id":"hsk3c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Chỉ cần bạn đồng ý, chúng ta sẽ xuất phát ngay.","payload":{"answerKey":"只要你同意，我们就马上出发。"},"question_order":4,"points":1},
  {"id":"hsk3c3q038","section_id":"hsk3c3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Tôi vừa về đến nhà được 10 phút.","payload":{"answerKey":"我刚到家十分钟。"},"question_order":5,"points":1},
  {"id":"hsk3c3q039","section_id":"hsk3c3s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 邻居是一对英国夫妻。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk3c3q040","section_id":"hsk3c3s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 他们来中国一年了。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk3c3q041","section_id":"hsk3c3s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 春节的时候，邻居请“我”去他们家做客。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk3c3q042","section_id":"hsk3c3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 他们先做什么？(Tāmen xiān zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 包饺子 (bāo jiǎozi)","isCorrect":true},{"order":1,"content":"B. 聊天儿 (liáotiānr)","isCorrect":false},{"order":2,"content":"C. 参加晚会 (cānjiā wǎnhuì)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk3c3q043","section_id":"hsk3c3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 邻居送给“我”什么？(Línjū sòng gěi “wǒ” shénme?)","payload":{"options":[{"order":0,"content":"A. 一本书 (yì běn shū)","isCorrect":false},{"order":1,"content":"B. 一张画 (yì zhāng huà)","isCorrect":true},{"order":2,"content":"C. 一些饺子 (yìxiē jiǎozi)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk3c3q044","section_id":"hsk3c3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 在英国过新年，大家一般会做什么？(Zài Yīngguó guò xīnnián, dàjiā yìbān huì zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 包饺子 (bāo jiǎozi)","isCorrect":false},{"order":1,"content":"B. 去朋友家参加晚会 (qù péngyou jiā cānjiā wǎnhuì)","isCorrect":true},{"order":2,"content":"C. 画画儿 (huà huàr)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk3c3q045","section_id":"hsk3c3s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Wǒ de xīn lín (jū) láizì Yīngguó.\n我的新邻（..........）来自英国。","payload":{"answerKey":"居","pinyinHint":"jū"},"question_order":1,"points":1},
  {"id":"hsk3c3q046","section_id":"hsk3c3s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Zhè běn shū bèi bié (rén) jièzǒu le.\n这本书被别（..........）借走了。","payload":{"answerKey":"人","pinyinHint":"rén"},"question_order":2,"points":1},
  {"id":"hsk3c3q047","section_id":"hsk3c3s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Wǒmen qù tú (shū) guǎn ba.\n我们去图（..........）馆吧。","payload":{"answerKey":"书","pinyinHint":"shū"},"question_order":3,"points":1},
  {"id":"hsk3c3q048","section_id":"hsk3c3s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Xuéxí yào jiān (chí).\n学习要坚（..........）。","payload":{"answerKey":"持","pinyinHint":"chí"},"question_order":4,"points":1},
  {"id":"hsk3c3q049","section_id":"hsk3c3s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Wǒ hěn xǐhuan dà xióng (māo).\n我很喜欢大熊（..........）。","payload":{"answerKey":"猫","pinyinHint":"māo"},"question_order":5,"points":1},
  {"id":"hsk3c3q050","section_id":"hsk3c3s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 60–80 chữ Hán kể về một lần đón Tết hoặc một ngày lễ của bạn.\nGợi ý dùng: 先……然后……、一边……一边……、被、只要……就……、关于","payload":{"rubric":"Chấm thủ công: khoảng 60–80 chữ Hán; kể rõ một lần đón Tết hoặc một ngày lễ; nội dung có nghĩa và dùng cấu trúc phù hợp. Gợi ý: 先……然后……、一边……一边……、被、只要……就……、关于。\n\nBài viết mẫu trong tài liệu (tham khảo): 今年春节，我和家人一起去奶奶家过节。我们先打扫房子，然后一起包饺子。晚上，大家一边吃饭一边看电视里的晚会，特别开心。我还给爷爷奶奶带了礼物，他们很喜欢。我觉得，只要家人在一起，就是最快乐的节日。"},"question_order":1,"points":1}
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
BEGIN
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk3c3assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 3 Chặng 3 seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk3c3assessment20261218'
  ) <> 50 THEN
    RAISE EXCEPTION 'HSK 3 Chặng 3 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk3c3s01', 20),
      ('hsk3c3s02', 8),
      ('hsk3c3s03', 5),
      ('hsk3c3s04', 5),
      ('hsk3c3s05', 6),
      ('hsk3c3s06', 5),
      ('hsk3c3s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 3 Chặng 3 seed has an unexpected question distribution';
  END IF;
END
$verify$;
