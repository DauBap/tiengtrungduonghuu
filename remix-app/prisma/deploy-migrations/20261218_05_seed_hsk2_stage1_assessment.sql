DO $seed$
DECLARE
  v_course_id TEXT;
  v_course_count INTEGER;
  v_order INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER, MIN("id")
  INTO v_course_count, v_course_id
  FROM "Course"
  WHERE "code" = 'HSK2-3.0';

  IF v_course_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one HSK2-3.0 course, found %', v_course_count;
  END IF;

  LOCK TABLE "Lesson", "CourseReviewSet", "CourseAssessment" IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (
    SELECT 1
    FROM "CourseAssessment"
    WHERE "id" = 'hsk2stage1assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 2 – Chặng 1 (Bài 1–5)')
  ) THEN
    RAISE EXCEPTION 'HSK 2 Chặng 1 assessment already exists; refusing to duplicate it';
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
    'hsk2stage1assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 2 – Chặng 1 (Bài 1–5)',
    $description$50 câu · 60 phút. Phạm vi: Bài 1–5 Giáo trình New HSK 2 và từ vựng HSK 1.

Ngữ pháp: 吧 (2), câu 是……的, câu kiêm ngữ (请/让), 还是……吧, 多 chỉ số ước lượng, bổ ngữ kết quả, động từ lặp lại, 过, 因为……所以……, cụm chữ 的, bổ ngữ xu hướng đơn, 都……了.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk2s1s01', 'hsk2stage1assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk2s1s02', 'hsk2stage1assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk2s1s03', 'hsk2stage1assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk2s1s04', 'hsk2stage1assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk2s1s05', 'hsk2stage1assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$今天是星期六，我和朋友安妮一起去商场。安妮是外国人，她来中国旅游。我们是打车去的。商场里人很多。安妮买了一条白色的裤子，我买了一个红色的书包。书包是送给我妹妹的，因为她很喜欢红色。我们买完东西，都下午四点了，所以我们去喝了奶茶。喝完奶茶，我们就打车回去了。

Pinyin:
Jīntiān shì xīngqīliù, wǒ hé péngyou Ānnī yìqǐ qù shāngchǎng. Ānnī shì wàiguó rén, tā lái Zhōngguó lǚyóu. Wǒmen shì dǎchē qù de. Shāngchǎng li rén hěn duō. Ānnī mǎile yì tiáo báisè de kùzi, wǒ mǎile yí ge hóngsè de shūbāo. Shūbāo shì sòng gěi wǒ mèimei de, yīnwèi tā hěn xǐhuan hóngsè. Wǒmen mǎiwán dōngxi, dōu xiàwǔ sì diǎn le, suǒyǐ wǒmen qù hēle nǎichá. Hēwán nǎichá, wǒmen jiù dǎchē huíqu le.$stimulus$, 5),
  ('hsk2s1s06', 'hsk2stage1assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk2s1s07', 'hsk2stage1assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk2s1q001","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “旅游” là:","payload":{"options":[{"order":0,"content":"A. lùyóu","isCorrect":false},{"order":1,"content":"B. lǚyóu","isCorrect":true},{"order":2,"content":"C. lǚyǒu","isCorrect":false},{"order":3,"content":"D. lǔyóu","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk2s1q002","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Từ nào có nghĩa là “giúp, giúp đỡ”?","payload":{"options":[{"order":0,"content":"A. 帮忙 (bāngmáng)","isCorrect":true},{"order":1,"content":"B. 介绍 (jièshào)","isCorrect":false},{"order":2,"content":"C. 准备 (zhǔnbèi)","isCorrect":false},{"order":3,"content":"D. 旅游 (lǚyóu)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk2s1q003","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Nghĩa của từ “公交车” (gōngjiāochē) là:","payload":{"options":[{"order":0,"content":"A. Tàu điện ngầm","isCorrect":false},{"order":1,"content":"B. Xe taxi","isCorrect":false},{"order":2,"content":"C. Xe buýt","isCorrect":true},{"order":3,"content":"D. Tàu hỏa","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk2s1q004","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào chỉ màu sắc?","payload":{"options":[{"order":0,"content":"A. 裤子 (kùzi)","isCorrect":false},{"order":1,"content":"B. 书包 (shūbāo)","isCorrect":false},{"order":2,"content":"C. 商场 (shāngchǎng)","isCorrect":false},{"order":3,"content":"D. 绿色 (lǜsè)","isCorrect":true}]},"question_order":4,"points":1},
  {"id":"hsk2s1q005","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. 我买了一___黑色的裤子。\nWǒ mǎile yì ___ hēisè de kùzi.","payload":{"options":[{"order":0,"content":"A. 本 (běn)","isCorrect":false},{"order":1,"content":"B. 条 (tiáo)","isCorrect":true},{"order":2,"content":"C. 杯 (bēi)","isCorrect":false},{"order":3,"content":"D. 个 (gè)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk2s1q006","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. Từ trái nghĩa với “白色” (báisè) là:","payload":{"options":[{"order":0,"content":"A. 黑色 (hēisè)","isCorrect":true},{"order":1,"content":"B. 红色 (hóngsè)","isCorrect":false},{"order":2,"content":"C. 绿色 (lǜsè)","isCorrect":false},{"order":3,"content":"D. 颜色 (yánsè)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk2s1q007","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 她请我们吃___北京烤鸭。\nTā qǐng wǒmen chī ___ Běijīng Kǎoyā.","payload":{"options":[{"order":0,"content":"A. 的 (de)","isCorrect":false},{"order":1,"content":"B. 吧 (ba)","isCorrect":false},{"order":2,"content":"C. 了 (le)","isCorrect":true},{"order":3,"content":"D. 吗 (ma)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk2s1q008","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. 你是什么时候来北京___？\nNǐ shì shénme shíhou lái Běijīng ___?","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":false},{"order":1,"content":"B. 的 (de)","isCorrect":true},{"order":2,"content":"C. 过 (guo)","isCorrect":false},{"order":3,"content":"D. 吗 (ma)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk2s1q009","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 老师___我们明天早点儿来。\nLǎoshī ___ wǒmen míngtiān zǎo diǎnr lái.","payload":{"options":[{"order":0,"content":"A. 给 (gěi)","isCorrect":false},{"order":1,"content":"B. 让 (ràng)","isCorrect":true},{"order":2,"content":"C. 跟 (gēn)","isCorrect":false},{"order":3,"content":"D. 等 (děng)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk2s1q010","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 外面下雨了，我们___打车去吧。\nWàimiàn xià yǔ le, wǒmen ___ dǎchē qù ba.","payload":{"options":[{"order":0,"content":"A. 但 (dàn)","isCorrect":false},{"order":1,"content":"B. 所以 (suǒyǐ)","isCorrect":false},{"order":2,"content":"C. 每 (měi)","isCorrect":false},{"order":3,"content":"D. 还是 (háishi)","isCorrect":true}]},"question_order":10,"points":1},
  {"id":"hsk2s1q011","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 我们学校有一万___学生。\nWǒmen xuéxiào yǒu yí wàn ___ xuésheng.","payload":{"options":[{"order":0,"content":"A. 几 (jǐ)","isCorrect":false},{"order":1,"content":"B. 少 (shǎo)","isCorrect":false},{"order":2,"content":"C. 多 (duō)","isCorrect":true},{"order":3,"content":"D. 每 (měi)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk2s1q012","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 我的饭吃___了，我们出去吧。\nWǒ de fàn chī ___ le, wǒmen chūqu ba.","payload":{"options":[{"order":0,"content":"A. 懂 (dǒng)","isCorrect":false},{"order":1,"content":"B. 来 (lái)","isCorrect":false},{"order":2,"content":"C. 去 (qù)","isCorrect":false},{"order":3,"content":"D. 完 (wán)","isCorrect":true}]},"question_order":12,"points":1},
  {"id":"hsk2s1q013","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 你说的话我听___了。\nNǐ shuō de huà wǒ tīng ___ le.","payload":{"options":[{"order":0,"content":"A. 懂 (dǒng)","isCorrect":true},{"order":1,"content":"B. 完 (wán)","isCorrect":false},{"order":2,"content":"C. 去 (qù)","isCorrect":false},{"order":3,"content":"D. 出 (chū)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk2s1q014","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 你累了，___吧。\nNǐ lèi le, ___ ba.","payload":{"options":[{"order":0,"content":"A. 休休息息","isCorrect":false},{"order":1,"content":"B. 休息过","isCorrect":false},{"order":2,"content":"C. 休息休息","isCorrect":true},{"order":3,"content":"D. 休息了","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk2s1q015","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 我去___西安，西安很好玩儿。\nWǒ qù ___ Xī'ān, Xī'ān hěn hǎowánr.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":false},{"order":1,"content":"B. 的 (de)","isCorrect":false},{"order":2,"content":"C. 过 (guo)","isCorrect":true},{"order":3,"content":"D. 吗 (ma)","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk2s1q016","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. ___我很累，___今天不想出去了。\n___ wǒ hěn lèi, ___ jīntiān bù xiǎng chūqu le.","payload":{"options":[{"order":0,"content":"A. 还是……吧","isCorrect":false},{"order":1,"content":"B. 因为……所以……","isCorrect":true},{"order":2,"content":"C. 都……了","isCorrect":false},{"order":3,"content":"D. 是……的","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk2s1q017","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 这个红色的书包是我___，那个白色的是我妹妹___。\nZhège hóngsè de shūbāo shì wǒ ___, nàge báisè de shì wǒ mèimei ___.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":false},{"order":1,"content":"B. 过 (guo)","isCorrect":false},{"order":2,"content":"C. 吧 (ba)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":true}]},"question_order":17,"points":1},
  {"id":"hsk2s1q018","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. (Người nói đang ở trong nhà) 爷爷，您快进___吧！\nYéye, nín kuài jìn ___ ba!","payload":{"options":[{"order":0,"content":"A. 来 (lái)","isCorrect":true},{"order":1,"content":"B. 去 (qù)","isCorrect":false},{"order":2,"content":"C. 上 (shang)","isCorrect":false},{"order":3,"content":"D. 下 (xia)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk2s1q019","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. (Người nói đang ở dưới tầng) 妈妈在下面等你，你快下___吧！\nMāma zài xiàmiàn děng nǐ, nǐ kuài xià ___ ba!","payload":{"options":[{"order":0,"content":"A. 去 (qu)","isCorrect":true},{"order":1,"content":"B. 上 (shang)","isCorrect":false},{"order":2,"content":"C. 进 (jin)","isCorrect":false},{"order":3,"content":"D. 来 (lai)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk2s1q020","section_id":"hsk2s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. ___八点了，你怎么还不起床？\n___ bā diǎn le, nǐ zěnme hái bù qǐchuáng?","payload":{"options":[{"order":0,"content":"A. 都 (dōu)","isCorrect":true},{"order":1,"content":"B. 就 (jiù)","isCorrect":false},{"order":2,"content":"C. 每 (měi)","isCorrect":false},{"order":3,"content":"D. 别 (bié)","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk2s1q021","section_id":"hsk2s1s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 请 (qǐng) / 她 (tā) / 我们 (wǒmen) / 吃 (chī) / 北京烤鸭 (Běijīng Kǎoyā)","payload":{"orderedTokens":["她","请","我们","吃","北京烤鸭"]},"question_order":1,"points":1},
  {"id":"hsk2s1q022","section_id":"hsk2s1s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 是 (shì) / 我 (wǒ) / 打车 (dǎchē) / 的 (de) / 来 (lái)","payload":{"orderedTokens":["我","是","打车","来","的"]},"question_order":2,"points":1},
  {"id":"hsk2s1q023","section_id":"hsk2s1s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 吧 (ba) / 还是 (háishi) / 坐 (zuò) / 我们 (wǒmen) / 公交车 (gōngjiāochē)","payload":{"orderedTokens":["我们","还是","坐","公交车","吧"]},"question_order":3,"points":1},
  {"id":"hsk2s1q024","section_id":"hsk2s1s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 完 (wán) / 了 (le) / 我 (wǒ) / 洗 (xǐ) / 手 (shǒu)","payload":{"orderedTokens":["我","洗","完","手","了"]},"question_order":4,"points":1},
  {"id":"hsk2s1q025","section_id":"hsk2s1s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 过 (guo) / 没 (méi) / 我 (wǒ) / 西安 (Xī'ān) / 去 (qù)","payload":{"orderedTokens":["我","没","去","过","西安"]},"question_order":5,"points":1},
  {"id":"hsk2s1q026","section_id":"hsk2s1s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 一起 (yìqǐ) / 我们 (wǒmen) / 吧 (ba) / 回去 (huíqu)","payload":{"orderedTokens":["我们","一起","回去","吧"]},"question_order":6,"points":1},
  {"id":"hsk2s1q027","section_id":"hsk2s1s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 送 (sòng) / 这 (zhè) / 是 (shì) / 的 (de) / 奶奶 (nǎinai) / 书包 (shūbāo)","payload":{"orderedTokens":["这","是","奶奶","送","的","书包"]},"question_order":7,"points":1},
  {"id":"hsk2s1q028","section_id":"hsk2s1s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 下来 (xiàlai) / 爷爷 (yéye) / 了 (le) / 走 (zǒu)","payload":{"orderedTokens":["爷爷","走","下来","了"]},"question_order":8,"points":1},
  {"id":"hsk2s1q029","section_id":"hsk2s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 不好意思，我来晚了。\n(Bù hǎoyìsi, wǒ lái wǎn le.)","payload":{"answerKey":"Xin lỗi, tôi đến muộn."},"question_order":1,"points":1},
  {"id":"hsk2s1q030","section_id":"hsk2s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 我们学校有很多外国学生。\n(Wǒmen xuéxiào yǒu hěn duō wàiguó xuésheng.)","payload":{"answerKey":"Trường chúng tôi có rất nhiều học sinh nước ngoài."},"question_order":2,"points":1},
  {"id":"hsk2s1q031","section_id":"hsk2s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 你看，那个穿红色裤子的人是我哥哥。\n(Nǐ kàn, nàge chuān hóngsè kùzi de rén shì wǒ gēge.)","payload":{"answerKey":"Bạn nhìn kìa, người mặc quần đỏ đó là anh trai tôi."},"question_order":3,"points":1},
  {"id":"hsk2s1q032","section_id":"hsk2s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 因为他很累，所以不想出去。\n(Yīnwèi tā hěn lèi, suǒyǐ bù xiǎng chūqu.)","payload":{"answerKey":"Vì anh ấy rất mệt nên không muốn ra ngoài."},"question_order":4,"points":1},
  {"id":"hsk2s1q033","section_id":"hsk2s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 你等一会儿，我准备一下就走。\n(Nǐ děng yíhuìr, wǒ zhǔnbèi yíxià jiù zǒu.)","payload":{"answerKey":"Bạn đợi một lát, tôi chuẩn bị một chút rồi đi ngay."},"question_order":5,"points":1},
  {"id":"hsk2s1q034","section_id":"hsk2s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Tôi đi máy bay đến Trung Quốc du lịch.","payload":{"answerKey":"我是坐飞机去中国旅游的。","acceptedAnswers":["我坐飞机去中国旅游。"]},"question_order":1,"points":1},
  {"id":"hsk2s1q035","section_id":"hsk2s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Mẹ bảo tôi về nhà sớm một chút.","payload":{"answerKey":"妈妈让我早点儿回家。"},"question_order":2,"points":1},
  {"id":"hsk2s1q036","section_id":"hsk2s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Bạn đã từng ăn vịt quay Bắc Kinh chưa?","payload":{"answerKey":"你吃过北京烤鸭吗？"},"question_order":3,"points":1},
  {"id":"hsk2s1q037","section_id":"hsk2s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Bạn làm xong chưa? Chúng ta cùng ra ngoài đi.","payload":{"answerKey":"你做完了吗？我们一起出去吧。"},"question_order":4,"points":1},
  {"id":"hsk2s1q038","section_id":"hsk2s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Cuốn sách này tôi đã đọc hiểu rồi.","payload":{"answerKey":"这本书我已经看懂了。"},"question_order":5,"points":1},
  {"id":"hsk2s1q039","section_id":"hsk2s1s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 安妮是来中国旅游的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk2s1q040","section_id":"hsk2s1s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 她们是坐公交车去商场的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk2s1q041","section_id":"hsk2s1s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 安妮买了一个书包。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk2s1q042","section_id":"hsk2s1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 书包是送给谁的？(Shūbāo shì sòng gěi shéi de?)","payload":{"options":[{"order":0,"content":"A. 奶奶 (nǎinai)","isCorrect":false},{"order":1,"content":"B. 安妮 (Ānnī)","isCorrect":false},{"order":2,"content":"C. 妹妹 (mèimei)","isCorrect":true}]},"question_order":4,"points":1},
  {"id":"hsk2s1q043","section_id":"hsk2s1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 她们买完东西的时候几点了？(Tāmen mǎiwán dōngxi de shíhou jǐ diǎn le?)","payload":{"options":[{"order":0,"content":"A. 两点 (liǎng diǎn)","isCorrect":false},{"order":1,"content":"B. 四点 (sì diǎn)","isCorrect":true},{"order":2,"content":"C. 八点 (bā diǎn)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk2s1q044","section_id":"hsk2s1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 她们买完东西做什么了？(Tāmen mǎiwán dōngxi zuò shénme le?)","payload":{"options":[{"order":0,"content":"A. 喝奶茶 (hē nǎichá)","isCorrect":true},{"order":1,"content":"B. 吃北京烤鸭 (chī Běijīng Kǎoyā)","isCorrect":false},{"order":2,"content":"C. 去车站 (qù chēzhàn)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk2s1q045","section_id":"hsk2s1s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Wǒ lái jiè ( shào ) yíxià.\n我来介（..........）一下。","payload":{"answerKey":"绍","pinyinHint":"shào"},"question_order":1,"points":1},
  {"id":"hsk2s1q046","section_id":"hsk2s1s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Wǒmen zuò gōng ( jiāo ) chē qù ba.\n我们坐公（..........）车去吧。","payload":{"answerKey":"交","pinyinHint":"jiāo"},"question_order":2,"points":1},
  {"id":"hsk2s1q047","section_id":"hsk2s1s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Nǐ ( měi ) tiān jǐ diǎn qǐchuáng?\n你（..........）天几点起床？","payload":{"answerKey":"每","pinyinHint":"měi"},"question_order":3,"points":1},
  {"id":"hsk2s1q048","section_id":"hsk2s1s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Zhè tiáo kùzi shì ( lǜ ) sè de.\n这条裤子是（..........）色的。","payload":{"answerKey":"绿","pinyinHint":"lǜ"},"question_order":4,"points":1},
  {"id":"hsk2s1q049","section_id":"hsk2s1s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Qǐng ( jìn ) lai ba!\n请（..........）来吧！","payload":{"answerKey":"进","pinyinHint":"jìn"},"question_order":5,"points":1},
  {"id":"hsk2s1q050","section_id":"hsk2s1s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 50–70 chữ Hán kể về một lần đi mua sắm hoặc đi chơi của bạn.\nGợi ý dùng: 是……的、一起、因为……所以……、V + 完、送","payload":{"rubric":"Viết đoạn văn khoảng 50–70 chữ Hán kể về một lần đi mua sắm hoặc đi chơi. Khuyến khích dùng 是……的、一起、因为……所以……、V + 完、送.\n\nBài viết mẫu trong tài liệu (tham khảo): 上个星期天，我和妈妈一起去商场了。我们是打车去的。我买了一条黑色的裤子，妈妈买了一个书包，是送给弟弟的。因为东西很多，我们都很累，所以买完东西就回家了。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk2stage1assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 2 Chặng 1 seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk2stage1assessment20261218'
  ) <> 50 THEN
    RAISE EXCEPTION 'HSK 2 Chặng 1 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk2s1s01', 20),
      ('hsk2s1s02', 8),
      ('hsk2s1s03', 5),
      ('hsk2s1s04', 5),
      ('hsk2s1s05', 6),
      ('hsk2s1s06', 5),
      ('hsk2s1s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 2 Chặng 1 seed has an unexpected question distribution';
  END IF;
END
$verify$;
