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
    WHERE "id" = 'hsk2stage3assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 2 – Chặng 3 (Bài 11–15)')
  ) THEN
    RAISE EXCEPTION 'HSK 2 Chặng 3 assessment already exists; refusing to duplicate it';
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
    'hsk2stage3assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 2 – Chặng 3 (Bài 11–15)',
    $description$50 câu · 60 phút. Phạm vi: Bài 11–15 Giáo trình New HSK 2, dùng thêm từ Bài 1–10 và HSK 1.

Ngữ pháp: 着 (1)(2), 最, các dạng câu so sánh (比……多了, 跟……一样, 比 + số lượng), câu hai tân ngữ, câu tồn hiện, 多……啊, bổ ngữ xu hướng kép, bổ ngữ động lượng 次, câu 有 (有……这么/那么).$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk2s3s01', 'hsk2stage3assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk2s3s02', 'hsk2stage3assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk2s3s03', 'hsk2stage3assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk2s3s04', 'hsk2stage3assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk2s3s05', 'hsk2stage3assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$我叫李文，今年十七岁，是高中生。我从小就很想出国看看。今年过年的时候，我和爸爸妈妈一起去了北京。我们是坐飞机去的，机票是在网上买的。北京比我们这里冷多了，但是酒店里面很舒服。我们去了颐和园，门票不太贵。那天是晴天，颐和园多漂亮啊！我们还吃了北京烤鸭，那是我第一次吃，我最喜欢吃了。我希望明年还能再去一次。

Pinyin:
Wǒ jiào Lǐ Wén, jīnnián shíqī suì, shì gāozhōngshēng. Wǒ cóngxiǎo jiù hěn xiǎng chūguó kànkan. Jīnnián guònián de shíhou, wǒ hé bàba māma yìqǐ qùle Běijīng. Wǒmen shì zuò fēijī qù de, jīpiào shì zài wǎngshang mǎi de. Běijīng bǐ wǒmen zhèlǐ lěng duō le, dànshì jiǔdiàn lǐmiàn hěn shūfu. Wǒmen qùle Yíhé Yuán, ménpiào bú tài guì. Nà tiān shì qíngtiān, Yíhé Yuán duō piàoliang a! Wǒmen hái chīle Běijīng Kǎoyā, nà shì wǒ dì yī cì chī, wǒ zuì xǐhuan chī le. Wǒ xīwàng míngnián hái néng zài qù yí cì.$stimulus$, 5),
  ('hsk2s3s06', 'hsk2stage3assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk2s3s07', 'hsk2stage3assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk2s3q001","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “洗手间” là:","payload":{"options":[{"order":0,"content":"A. xǐshǒujiān","isCorrect":true},{"order":1,"content":"B. xíshǒujiān","isCorrect":false},{"order":2,"content":"C. xǐshòujiān","isCorrect":false},{"order":3,"content":"D. xǐshǒujiàn","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk2s3q002","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “跳舞” là:","payload":{"options":[{"order":0,"content":"A. tiáowǔ","isCorrect":false},{"order":1,"content":"B. tiàowǔ","isCorrect":true},{"order":2,"content":"C. diàowǔ","isCorrect":false},{"order":3,"content":"D. tiàowù","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk2s3q003","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “hiệu thuốc”?","payload":{"options":[{"order":0,"content":"A. 酒店 (jiǔdiàn)","isCorrect":false},{"order":1,"content":"B. 饭馆 (fànguǎn)","isCorrect":false},{"order":2,"content":"C. 药店 (yàodiàn)","isCorrect":true},{"order":3,"content":"D. 商场 (shāngchǎng)","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk2s3q004","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Nghĩa của từ “门票” (ménpiào) là:","payload":{"options":[{"order":0,"content":"A. Vé máy bay","isCorrect":false},{"order":1,"content":"B. Vé vào cửa","isCorrect":true},{"order":2,"content":"C. Vé tàu","isCorrect":false},{"order":3,"content":"D. Cửa ra vào","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk2s3q005","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. Từ trái nghĩa với “前面” (qiánmiàn) là:","payload":{"options":[{"order":0,"content":"A. 上面 (shàngmiàn)","isCorrect":false},{"order":1,"content":"B. 里面 (lǐmiàn)","isCorrect":false},{"order":2,"content":"C. 外面 (wàimiàn)","isCorrect":false},{"order":3,"content":"D. 后面 (hòumiàn)","isCorrect":true}]},"question_order":5,"points":1},
  {"id":"hsk2s3q006","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 今天是___天，天气很好。\nJīntiān shì ___ tiān, tiānqì hěn hǎo.","payload":{"options":[{"order":0,"content":"A. 楼 (lóu)","isCorrect":false},{"order":1,"content":"B. 站 (zhàn)","isCorrect":false},{"order":2,"content":"C. 晴 (qíng)","isCorrect":true},{"order":3,"content":"D. 路 (lù)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk2s3q007","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 他头___，今天不能去上班了。\nTā tóu ___, jīntiān bù néng qù shàngbān le.","payload":{"options":[{"order":0,"content":"A. 坏 (huài)","isCorrect":false},{"order":1,"content":"B. 疼 (téng)","isCorrect":true},{"order":2,"content":"C. 慢 (màn)","isCorrect":false},{"order":3,"content":"D. 远 (yuǎn)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk2s3q008","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. 她笑___说：“谢谢你！”\nTā xiào ___ shuō: “Xièxie nǐ!”","payload":{"options":[{"order":0,"content":"A. 过 (guo)","isCorrect":false},{"order":1,"content":"B. 了 (le)","isCorrect":false},{"order":2,"content":"C. 得 (de)","isCorrect":false},{"order":3,"content":"D. 着 (zhe)","isCorrect":true}]},"question_order":8,"points":1},
  {"id":"hsk2s3q009","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 前面走过来___一个人。\nQiánmiàn zǒu guòlai ___ yí ge rén.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":true},{"order":1,"content":"B. 过 (guo)","isCorrect":false},{"order":2,"content":"C. 得 (de)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk2s3q010","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 在我们家，爷爷起床起得___早。\nZài wǒmen jiā, yéye qǐchuáng qǐ de ___ zǎo.","payload":{"options":[{"order":0,"content":"A. 比 (bǐ)","isCorrect":false},{"order":1,"content":"B. 跟 (gēn)","isCorrect":false},{"order":2,"content":"C. 最 (zuì)","isCorrect":true},{"order":3,"content":"D. 一起 (yìqǐ)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk2s3q011","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 这里___北京冷多了。\nZhèlǐ ___ Běijīng lěng duō le.","payload":{"options":[{"order":0,"content":"A. 跟 (gēn)","isCorrect":false},{"order":1,"content":"B. 比 (bǐ)","isCorrect":true},{"order":2,"content":"C. 离 (lí)","isCorrect":false},{"order":3,"content":"D. 从 (cóng)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk2s3q012","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 哥哥跟弟弟___高。\nGēge gēn dìdi ___ gāo.","payload":{"options":[{"order":0,"content":"A. 那么 (nàme)","isCorrect":false},{"order":1,"content":"B. 比 (bǐ)","isCorrect":false},{"order":2,"content":"C. 最 (zuì)","isCorrect":false},{"order":3,"content":"D. 一样 (yíyàng)","isCorrect":true}]},"question_order":12,"points":1},
  {"id":"hsk2s3q013","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 他___我大两岁。\nTā ___ wǒ dà liǎng suì.","payload":{"options":[{"order":0,"content":"A. 比 (bǐ)","isCorrect":true},{"order":1,"content":"B. 跟 (gēn)","isCorrect":false},{"order":2,"content":"C. 没有 (méiyǒu)","isCorrect":false},{"order":3,"content":"D. 离 (lí)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk2s3q014","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 妈妈___了我一个手表。\nMāma ___ le wǒ yí ge shǒubiǎo.","payload":{"options":[{"order":0,"content":"A. 让 (ràng)","isCorrect":false},{"order":1,"content":"B. 比 (bǐ)","isCorrect":false},{"order":2,"content":"C. 送 (sòng)","isCorrect":true},{"order":3,"content":"D. 离 (lí)","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk2s3q015","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 你看，这些花多漂亮___！\nNǐ kàn, zhèxiē huā duō piàoliang ___!","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 啊 (a)","isCorrect":true},{"order":2,"content":"C. 呢 (ne)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk2s3q016","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 他从楼上走___来了。\nTā cóng lóu shang zǒu ___ lai le.","payload":{"options":[{"order":0,"content":"A. 进 (jìn)","isCorrect":false},{"order":1,"content":"B. 出 (chū)","isCorrect":false},{"order":2,"content":"C. 回 (huí)","isCorrect":false},{"order":3,"content":"D. 下 (xià)","isCorrect":true}]},"question_order":16,"points":1},
  {"id":"hsk2s3q017","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 这个电影我看了两___。\nZhège diànyǐng wǒ kànle liǎng ___.","payload":{"options":[{"order":0,"content":"A. 个 (ge)","isCorrect":false},{"order":1,"content":"B. 本 (běn)","isCorrect":false},{"order":2,"content":"C. 次 (cì)","isCorrect":true},{"order":3,"content":"D. 条 (tiáo)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk2s3q018","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 我弟弟___我这么高了。\nWǒ dìdi ___ wǒ zhème gāo le.","payload":{"options":[{"order":0,"content":"A. 有 (yǒu)","isCorrect":true},{"order":1,"content":"B. 是 (shì)","isCorrect":false},{"order":2,"content":"C. 比 (bǐ)","isCorrect":false},{"order":3,"content":"D. 跟 (gēn)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk2s3q019","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 机场离这儿很远，我们___打车去吧。\nJīchǎng lí zhèr hěn yuǎn, wǒmen ___ dǎchē qù ba.","payload":{"options":[{"order":0,"content":"A. 但是 (dànshì)","isCorrect":false},{"order":1,"content":"B. 还是 (háishi)","isCorrect":true},{"order":2,"content":"C. 所以 (suǒyǐ)","isCorrect":false},{"order":3,"content":"D. 可能 (kěnéng)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk2s3q020","section_id":"hsk2s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 天阴了，___要下雨了。\nTiān yīn le, ___ yào xià yǔ le.","payload":{"options":[{"order":0,"content":"A. 已经 (yǐjīng)","isCorrect":false},{"order":1,"content":"B. 经常 (jīngcháng)","isCorrect":false},{"order":2,"content":"C. 最 (zuì)","isCorrect":false},{"order":3,"content":"D. 可能 (kěnéng)","isCorrect":true}]},"question_order":20,"points":1},
  {"id":"hsk2s3q021","section_id":"hsk2s3s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 着 (zhe) / 门 (mén) / 开 (kāi) / 呢 (ne)","payload":{"orderedTokens":["门","开","着","呢"]},"question_order":1,"points":1},
  {"id":"hsk2s3q022","section_id":"hsk2s3s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 最 (zuì) / 我 (wǒ) / 喜欢 (xǐhuan) / 中国菜 (Zhōngguó cài) / 吃 (chī)","payload":{"orderedTokens":["我","最","喜欢","吃","中国菜"]},"question_order":2,"points":1},
  {"id":"hsk2s3q023","section_id":"hsk2s3s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 多了 (duō le) / 北京 (Běijīng) / 这里 (zhèlǐ) / 冷 (lěng) / 比 (bǐ)","payload":{"orderedTokens":["这里","比","北京","冷","多了"]},"question_order":3,"points":1},
  {"id":"hsk2s3q024","section_id":"hsk2s3s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 一样 (yíyàng) / 我 (wǒ) / 跟 (gēn) / 高 (gāo) / 哥哥 (gēge)","payload":{"orderedTokens":["我","跟","哥哥","一样","高"]},"question_order":4,"points":1},
  {"id":"hsk2s3q025","section_id":"hsk2s3s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 给 (gěi) / 妈妈 (māma) / 一本书 (yì běn shū) / 我 (wǒ) / 了 (le)","payload":{"orderedTokens":["妈妈","给","了","我","一本书"]},"question_order":5,"points":1},
  {"id":"hsk2s3q026","section_id":"hsk2s3s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 门口 (ménkǒu) / 很多人 (hěn duō rén) / 站着 (zhànzhe)","payload":{"orderedTokens":["门口","站着","很多人"]},"question_order":6,"points":1},
  {"id":"hsk2s3q027","section_id":"hsk2s3s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 跑 (pǎo) / 进来 (jìnlai) / 一个小孩儿 (yí ge xiǎoháir) / 了 (le)","payload":{"orderedTokens":["一个小孩儿","跑","进来","了"]},"question_order":7,"points":1},
  {"id":"hsk2s3q028","section_id":"hsk2s3s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 一次 (yí cì) / 我 (wǒ) / 再去 (zài qù) / 想 (xiǎng) / 中国 (Zhōngguó)","payload":{"orderedTokens":["我","想","再去","中国","一次"]},"question_order":8,"points":1},
  {"id":"hsk2s3q029","section_id":"hsk2s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 我头疼，想去药店买点儿药。\n(Wǒ tóu téng, xiǎng qù yàodiàn mǎi diǎnr yào.)","payload":{"answerKey":"Tôi đau đầu, muốn đi hiệu thuốc mua ít thuốc."},"question_order":1,"points":1},
  {"id":"hsk2s3q030","section_id":"hsk2s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 外面下着雨呢，你别出去了。\n(Wàimiàn xiàzhe yǔ ne, nǐ bié chūqu le.)","payload":{"answerKey":"Bên ngoài đang mưa, bạn đừng ra ngoài nữa."},"question_order":2,"points":1},
  {"id":"hsk2s3q031","section_id":"hsk2s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 这个女孩儿的眼睛多漂亮啊！\n(Zhège nǚháir de yǎnjing duō piàoliang a!)","payload":{"answerKey":"Đôi mắt của cô bé này đẹp quá!"},"question_order":3,"points":1},
  {"id":"hsk2s3q032","section_id":"hsk2s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 你可能走错路了，药店在前面。\n(Nǐ kěnéng zǒucuò lù le, yàodiàn zài qiánmiàn.)","payload":{"answerKey":"Có lẽ bạn đi nhầm đường rồi, hiệu thuốc ở phía trước."},"question_order":4,"points":1},
  {"id":"hsk2s3q033","section_id":"hsk2s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 我去过两次颐和园，还想再去一次。\n(Wǒ qùguo liǎng cì Yíhé Yuán, hái xiǎng zài qù yí cì.)","payload":{"answerKey":"Tôi đã đến Di Hòa Viên hai lần, còn muốn đi thêm một lần nữa."},"question_order":5,"points":1},
  {"id":"hsk2s3q034","section_id":"hsk2s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Đây là lần đầu tiên tôi ra nước ngoài.","payload":{"answerKey":"这是我第一次出国。"},"question_order":1,"points":1},
  {"id":"hsk2s3q035","section_id":"hsk2s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Trong lớp chúng tôi, bạn ấy chạy nhanh nhất.","payload":{"answerKey":"我们班他跑得最快。","acceptedAnswers":["他在我们班跑得最快。"]},"question_order":2,"points":1},
  {"id":"hsk2s3q036","section_id":"hsk2s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Nhà vệ sinh ở đâu? Ở phía trước, bên trái.","payload":{"answerKey":"洗手间在哪儿？在前面，左边。"},"question_order":3,"points":1},
  {"id":"hsk2s3q037","section_id":"hsk2s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Hôm nay nóng hơn hôm qua nhiều.","payload":{"answerKey":"今天比昨天热多了。"},"question_order":4,"points":1},
  {"id":"hsk2s3q038","section_id":"hsk2s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Cô ấy nói cho tôi biết tên của cô ấy.","payload":{"answerKey":"她告诉我她的名字。"},"question_order":5,"points":1},
  {"id":"hsk2s3q039","section_id":"hsk2s3s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 李文是高中生。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk2s3q040","section_id":"hsk2s3s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 他们是坐火车去北京的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk2s3q041","section_id":"hsk2s3s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 北京没有他们那里冷。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk2s3q042","section_id":"hsk2s3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 他们的机票是在哪儿买的？(Tāmen de jīpiào shì zài nǎr mǎi de?)","payload":{"options":[{"order":0,"content":"A. 机场 (jīchǎng)","isCorrect":false},{"order":1,"content":"B. 网上 (wǎngshang)","isCorrect":true},{"order":2,"content":"C. 酒店 (jiǔdiàn)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk2s3q043","section_id":"hsk2s3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 他们去颐和园那天，天气怎么样？(Tāmen qù Yíhé Yuán nà tiān, tiānqì zěnmeyàng?)","payload":{"options":[{"order":0,"content":"A. 晴天 (qíngtiān)","isCorrect":true},{"order":1,"content":"B. 阴天 (yīntiān)","isCorrect":false},{"order":2,"content":"C. 下雨 (xià yǔ)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk2s3q044","section_id":"hsk2s3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 李文希望明年做什么？(Lǐ Wén xīwàng míngnián zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 学跳舞 (xué tiàowǔ)","isCorrect":false},{"order":1,"content":"B. 再去一次北京 (zài qù yí cì Běijīng)","isCorrect":true},{"order":2,"content":"C. 上高中 (shàng gāozhōng)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk2s3q045","section_id":"hsk2s3s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Wǒ tóu ( téng ), xiǎng huí jiā xiūxi.\n我头（..........），想回家休息。","payload":{"answerKey":"疼","pinyinHint":"téng"},"question_order":1,"points":1},
  {"id":"hsk2s3q046","section_id":"hsk2s3s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Qǐngwèn, xǐshǒu ( jiān ) zài nǎr?\n请问，洗手（..........）在哪儿？","payload":{"answerKey":"间","pinyinHint":"jiān"},"question_order":2,"points":1},
  {"id":"hsk2s3q047","section_id":"hsk2s3s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Wǒ gēge shì gāo ( zhōng ) shēng.\n我哥哥是高（..........）生。","payload":{"answerKey":"中","pinyinHint":"zhōng"},"question_order":3,"points":1},
  {"id":"hsk2s3q048","section_id":"hsk2s3s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Nǐ de yǎn ( jing ) zhēn piàoliang.\n你的眼（..........）真漂亮。","payload":{"answerKey":"睛","pinyinHint":"jing"},"question_order":4,"points":1},
  {"id":"hsk2s3q049","section_id":"hsk2s3s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Nàr de mén ( piào ) bú guì.\n那儿的门（..........）不贵。","payload":{"answerKey":"票","pinyinHint":"piào"},"question_order":5,"points":1},
  {"id":"hsk2s3q050","section_id":"hsk2s3s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 50–70 chữ Hán kể về một chuyến đi hoặc một lần đón Tết của bạn.\nGợi ý dùng: 过年、最、比……多了、第一次、多……啊、再……一次、希望","payload":{"rubric":"Viết đoạn văn khoảng 50–70 chữ Hán kể về một chuyến đi hoặc một lần đón Tết. Khuyến khích dùng 过年、最、比……多了、第一次、多……啊、再……一次、希望.\n\nBài viết mẫu trong tài liệu (tham khảo): 去年过年的时候，我和家人一起去了中国。那是我第一次出国。中国比越南冷多了，但是我们都很快乐。我们去了颐和园，那里多漂亮啊！我最喜欢吃北京烤鸭。我希望明年还能再去一次。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk2stage3assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 2 Chặng 3 seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk2stage3assessment20261218'
  ) <> 50 THEN
    RAISE EXCEPTION 'HSK 2 Chặng 3 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk2s3s01', 20),
      ('hsk2s3s02', 8),
      ('hsk2s3s03', 5),
      ('hsk2s3s04', 5),
      ('hsk2s3s05', 6),
      ('hsk2s3s06', 5),
      ('hsk2s3s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 2 Chặng 3 seed has an unexpected question distribution';
  END IF;
END
$verify$;
