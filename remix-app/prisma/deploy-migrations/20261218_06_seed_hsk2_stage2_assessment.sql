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
    WHERE "id" = 'hsk2stage2assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 2 – Chặng 2 (Bài 6–10)')
  ) THEN
    RAISE EXCEPTION 'HSK 2 Chặng 2 assessment already exists; refusing to duplicate it';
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
    'hsk2stage2assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 2 – Chặng 2 (Bài 6–10)',
    $description$50 câu · 60 phút. Phạm vi: Bài 6–10 Giáo trình New HSK 2, dùng thêm từ Bài 1–5 và HSK 1.

Ngữ pháp: tính từ lặp lại, 什么的, 地, 一……就……, bổ ngữ trạng thái 得, câu so sánh (比, 没有……那么), 虽然……但是……, 离, bổ ngữ thời lượng, câu vị ngữ chủ vị, câu hỏi lựa chọn 还是, 要/快/快要/就要……了.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk2s2s01', 'hsk2stage2assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk2s2s02', 'hsk2stage2assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk2s2s03', 'hsk2stage2assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk2s2s04', 'hsk2stage2assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk2s2s05', 'hsk2stage2assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$我叫大卫，现在在北京学习汉语。我的爱好是运动，篮球、足球、游泳什么的，我都喜欢。我每天早上六点就起床去跑步，跑一个小时。我的中国朋友小王篮球打得很好，我没有他打得那么好。下个星期就要考试了，所以这几天我们没有去打球，每天都在教室里准备考试。虽然很累，但是我们都很快乐。

Pinyin:
Wǒ jiào Dàwèi, xiànzài zài Běijīng xuéxí Hànyǔ. Wǒ de àihào shì yùndòng, lánqiú, zúqiú, yóuyǒng shénmede, wǒ dōu xǐhuan. Wǒ měi tiān zǎoshang liù diǎn jiù qǐchuáng qù pǎobù, pǎo yí ge xiǎoshí. Wǒ de Zhōngguó péngyou Xiǎo Wáng lánqiú dǎ de hěn hǎo, wǒ méiyǒu tā dǎ de nàme hǎo. Xià ge xīngqī jiùyào kǎoshì le, suǒyǐ zhè jǐ tiān wǒmen méiyǒu qù dǎ qiú, měi tiān dōu zài jiàoshì li zhǔnbèi kǎoshì. Suīrán hěn lèi, dànshì wǒmen dōu hěn kuàilè.$stimulus$, 5),
  ('hsk2s2s06', 'hsk2stage2assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk2s2s07', 'hsk2stage2assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk2s2q001","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “舒服” là:","payload":{"options":[{"order":0,"content":"A. shūfu","isCorrect":true},{"order":1,"content":"B. shūfú","isCorrect":false},{"order":2,"content":"C. shùfu","isCorrect":false},{"order":3,"content":"D. sūfu","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk2s2q002","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “考试” là:","payload":{"options":[{"order":0,"content":"A. kǎoshi","isCorrect":false},{"order":1,"content":"B. kǎoshì","isCorrect":true},{"order":2,"content":"C. kàoshì","isCorrect":false},{"order":3,"content":"D. gǎoshì","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk2s2q003","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “đồng hồ đeo tay”?","payload":{"options":[{"order":0,"content":"A. 本子 (běnzi)","isCorrect":false},{"order":1,"content":"B. 咖啡 (kāfēi)","isCorrect":false},{"order":2,"content":"C. 饭馆 (fànguǎn)","isCorrect":false},{"order":3,"content":"D. 手表 (shǒubiǎo)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk2s2q004","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Nghĩa của từ “记得” (jìde) là:","payload":{"options":[{"order":0,"content":"A. Quên","isCorrect":false},{"order":1,"content":"B. Nhớ","isCorrect":true},{"order":2,"content":"C. Hiểu","isCorrect":false},{"order":3,"content":"D. Biết","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk2s2q005","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. Từ trái nghĩa với “近” (jìn) là:","payload":{"options":[{"order":0,"content":"A. 高 (gāo)","isCorrect":false},{"order":1,"content":"B. 坏 (huài)","isCorrect":false},{"order":2,"content":"C. 远 (yuǎn)","isCorrect":true},{"order":3,"content":"D. 长 (cháng)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk2s2q006","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 他慢慢___走进来了。\nTā mànmàn ___ zǒu jìnlai le.","payload":{"options":[{"order":0,"content":"A. 的 (de)","isCorrect":false},{"order":1,"content":"B. 得 (de)","isCorrect":false},{"order":2,"content":"C. 地 (de)","isCorrect":true},{"order":3,"content":"D. 了 (le)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk2s2q007","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 他跑___很快。\nTā pǎo ___ hěn kuài.","payload":{"options":[{"order":0,"content":"A. 得 (de)","isCorrect":true},{"order":1,"content":"B. 地 (de)","isCorrect":false},{"order":2,"content":"C. 的 (de)","isCorrect":false},{"order":3,"content":"D. 了 (le)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk2s2q008","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. Câu nào dùng đúng tính từ lặp lại?","payload":{"options":[{"order":0,"content":"A. 他高高兴兴地回家了。","isCorrect":true},{"order":1,"content":"B. 他高兴高兴地回家了。","isCorrect":false},{"order":2,"content":"C. 他很高高兴兴地回家了。","isCorrect":false},{"order":3,"content":"D. 他高高兴兴得回家了。","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk2s2q009","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 我们去商场买了衣服、裤子___。\nWǒmen qù shāngchǎng mǎile yīfu, kùzi ___.","payload":{"options":[{"order":0,"content":"A. 的 (de)","isCorrect":false},{"order":1,"content":"B. 什么的 (shénmede)","isCorrect":true},{"order":2,"content":"C. 了 (le)","isCorrect":false},{"order":3,"content":"D. 吧 (ba)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk2s2q010","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 他___下课___去踢足球。\nTā ___ xiàkè ___ qù tī zúqiú.","payload":{"options":[{"order":0,"content":"A. 因为……所以……","isCorrect":false},{"order":1,"content":"B. 虽然……但是……","isCorrect":false},{"order":2,"content":"C. 一……就……","isCorrect":true},{"order":3,"content":"D. 还是……吧","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk2s2q011","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. ___他很累，___他还是去跑步了。\n___ tā hěn lèi, ___ tā háishi qù pǎobù le.","payload":{"options":[{"order":0,"content":"A. 一……就……","isCorrect":false},{"order":1,"content":"B. 因为……所以……","isCorrect":false},{"order":2,"content":"C. 还是……吧","isCorrect":false},{"order":3,"content":"D. 虽然……但是……","isCorrect":true}]},"question_order":11,"points":1},
  {"id":"hsk2s2q012","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 今天___昨天冷一点儿。\nJīntiān ___ zuótiān lěng yìdiǎnr.","payload":{"options":[{"order":0,"content":"A. 跟 (gēn)","isCorrect":false},{"order":1,"content":"B. 从 (cóng)","isCorrect":false},{"order":2,"content":"C. 离 (lí)","isCorrect":false},{"order":3,"content":"D. 比 (bǐ)","isCorrect":true}]},"question_order":12,"points":1},
  {"id":"hsk2s2q013","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 我___我哥哥那么高。\nWǒ ___ wǒ gēge nàme gāo.","payload":{"options":[{"order":0,"content":"A. 不是 (bú shì)","isCorrect":false},{"order":1,"content":"B. 没有 (méiyǒu)","isCorrect":true},{"order":2,"content":"C. 不 (bù)","isCorrect":false},{"order":3,"content":"D. 别 (bié)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk2s2q014","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 我家___饭馆很近。\nWǒ jiā ___ fànguǎn hěn jìn.","payload":{"options":[{"order":0,"content":"A. 离 (lí)","isCorrect":true},{"order":1,"content":"B. 从 (cóng)","isCorrect":false},{"order":2,"content":"C. 往 (wǎng)","isCorrect":false},{"order":3,"content":"D. 给 (gěi)","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk2s2q015","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 我等了你一个___。\nWǒ děngle nǐ yí ge ___.","payload":{"options":[{"order":0,"content":"A. 点 (diǎn)","isCorrect":false},{"order":1,"content":"B. 次 (cì)","isCorrect":false},{"order":2,"content":"C. 周 (zhōu)","isCorrect":false},{"order":3,"content":"D. 小时 (xiǎoshí)","isCorrect":true}]},"question_order":15,"points":1},
  {"id":"hsk2s2q016","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 你喝咖啡___奶茶？\nNǐ hē kāfēi ___ nǎichá?","payload":{"options":[{"order":0,"content":"A. 但是 (dànshì)","isCorrect":false},{"order":1,"content":"B. 还是 (háishi)","isCorrect":true},{"order":2,"content":"C. 所以 (suǒyǐ)","isCorrect":false},{"order":3,"content":"D. 虽然 (suīrán)","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk2s2q017","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 火车就要开___，快走吧！\nHuǒchē jiùyào kāi ___, kuài zǒu ba!","payload":{"options":[{"order":0,"content":"A. 吗 (ma)","isCorrect":false},{"order":1,"content":"B. 过 (guo)","isCorrect":false},{"order":2,"content":"C. 了 (le)","isCorrect":true},{"order":3,"content":"D. 的 (de)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk2s2q018","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 我们下个星期___考试了。\nWǒmen xià ge xīngqī ___ kǎoshì le.","payload":{"options":[{"order":0,"content":"A. 快 (kuài)","isCorrect":false},{"order":1,"content":"B. 快要 (kuàiyào)","isCorrect":false},{"order":2,"content":"C. 就要 (jiùyào)","isCorrect":true},{"order":3,"content":"D. 已经 (yǐjīng)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk2s2q019","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 她个子___高。\nTā gèzi ___ gāo.","payload":{"options":[{"order":0,"content":"A. 很 (hěn)","isCorrect":true},{"order":1,"content":"B. 得 (de)","isCorrect":false},{"order":2,"content":"C. 地 (de)","isCorrect":false},{"order":3,"content":"D. 比 (bǐ)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk2s2q020","section_id":"hsk2s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 对不起，我___你的生日了！\nDuìbuqǐ, wǒ ___ nǐ de shēngrì le!","payload":{"options":[{"order":0,"content":"A. 记得 (jìde)","isCorrect":false},{"order":1,"content":"B. 准备 (zhǔnbèi)","isCorrect":false},{"order":2,"content":"C. 画 (huà)","isCorrect":false},{"order":3,"content":"D. 忘 (wàng)","isCorrect":true}]},"question_order":20,"points":1},
  {"id":"hsk2s2q021","section_id":"hsk2s2s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 得 (de) / 好 (hǎo) / 他 (tā) / 很 (hěn) / 篮球 (lánqiú) / 打 (dǎ)","payload":{"orderedTokens":["他","篮球","打","得","很","好"]},"question_order":1,"points":1},
  {"id":"hsk2s2q022","section_id":"hsk2s2s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 比 (bǐ) / 贵 (guì) / 这个手表 (zhège shǒubiǎo) / 那个 (nàge) / 一百块 (yìbǎi kuài)","payload":{"orderedTokens":["这个手表","比","那个","贵","一百块"]},"question_order":2,"points":1},
  {"id":"hsk2s2q023","section_id":"hsk2s2s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 没有 (méiyǒu) / 那么 (nàme) / 好 (hǎo) / 我 (wǒ) / 他 (tā) / 画得 (huà de)","payload":{"orderedTokens":["我","没有","他","画得","那么","好"],"acceptedAnswers":["我画得没有他那么好"]},"question_order":3,"points":1},
  {"id":"hsk2s2q024","section_id":"hsk2s2s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 离 (lí) / 远 (yuǎn) / 学校 (xuéxiào) / 不 (bù) / 我家 (wǒ jiā)","payload":{"orderedTokens":["我家","离","学校","不","远"]},"question_order":4,"points":1},
  {"id":"hsk2s2q025","section_id":"hsk2s2s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 一 (yī) / 就 (jiù) / 他 (tā) / 回家 (huí jiā) / 睡觉 (shuìjiào)","payload":{"orderedTokens":["他","一","回家","就","睡觉"]},"question_order":5,"points":1},
  {"id":"hsk2s2q026","section_id":"hsk2s2s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 跑 (pǎo) / 了 (le) / 我们 (wǒmen) / 两个小时 (liǎng ge xiǎoshí)","payload":{"orderedTokens":["我们","跑","了","两个小时"]},"question_order":6,"points":1},
  {"id":"hsk2s2q027","section_id":"hsk2s2s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 考试 (kǎoshì) / 了 (le) / 就要 (jiùyào) / 明天 (míngtiān) / 我们 (wǒmen)","payload":{"orderedTokens":["我们","明天","就要","考试","了"]},"question_order":7,"points":1},
  {"id":"hsk2s2q028","section_id":"hsk2s2s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 这个饭馆 (zhège fànguǎn) / 虽然 (suīrán) / 很贵 (hěn guì) / 但是 (dànshì) / 很好吃 (hěn hǎochī)","payload":{"orderedTokens":["这个饭馆","虽然","很贵","但是","很好吃"]},"question_order":8,"points":1},
  {"id":"hsk2s2q029","section_id":"hsk2s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 我从八点开始学习，学了三个小时。\n(Wǒ cóng bā diǎn kāishǐ xuéxí, xuéle sān ge xiǎoshí.)","payload":{"answerKey":"Tôi bắt đầu học từ 8 giờ, học ba tiếng đồng hồ."},"question_order":1,"points":1},
  {"id":"hsk2s2q030","section_id":"hsk2s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 你还记得我的生日吗？\n(Nǐ hái jìde wǒ de shēngrì ma?)","payload":{"answerKey":"Bạn còn nhớ sinh nhật của tôi không?"},"question_order":2,"points":1},
  {"id":"hsk2s2q031","section_id":"hsk2s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 他画画儿画得很好，我没有他画得那么好。\n(Tā huà huàr huà de hěn hǎo, wǒ méiyǒu tā huà de nàme hǎo.)","payload":{"answerKey":"Anh ấy vẽ tranh rất đẹp, tôi vẽ không đẹp bằng anh ấy."},"question_order":3,"points":1},
  {"id":"hsk2s2q032","section_id":"hsk2s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 饭馆门口有一个男孩儿在等你。\n(Fànguǎn ménkǒu yǒu yí ge nánháir zài děng nǐ.)","payload":{"answerKey":"Trước cửa quán ăn có một cậu bé đang đợi bạn."},"question_order":4,"points":1},
  {"id":"hsk2s2q033","section_id":"hsk2s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 这个词你写错了，后面的字不对。\n(Zhège cí nǐ xiěcuò le, hòumiàn de zì bú duì.)","payload":{"answerKey":"Từ này bạn viết sai rồi, chữ phía sau không đúng."},"question_order":5,"points":1},
  {"id":"hsk2s2q034","section_id":"hsk2s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Anh ấy chạy nhanh hơn tôi.","payload":{"answerKey":"他比我跑得快。","acceptedAnswers":["他跑得比我快。"]},"question_order":1,"points":1},
  {"id":"hsk2s2q035","section_id":"hsk2s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Trường học cách nhà tôi không xa lắm.","payload":{"answerKey":"学校离我家不太远。"},"question_order":2,"points":1},
  {"id":"hsk2s2q036","section_id":"hsk2s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Tuy anh ấy rất bận, nhưng ngày nào cũng chạy bộ.","payload":{"answerKey":"他虽然很忙，但是每天都跑步。"},"question_order":3,"points":1},
  {"id":"hsk2s2q037","section_id":"hsk2s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Chúng tôi đã đợi bạn nửa tiếng rồi.","payload":{"answerKey":"我们等了你半个小时了。"},"question_order":4,"points":1},
  {"id":"hsk2s2q038","section_id":"hsk2s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Sắp khai giảng rồi, bạn đã chuẩn bị xong chưa?","payload":{"answerKey":"快要开学了，你准备好了吗？"},"question_order":5,"points":1},
  {"id":"hsk2s2q039","section_id":"hsk2s2s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 大卫的爱好是运动。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk2s2q040","section_id":"hsk2s2s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 大卫每天早上跑两个小时。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk2s2q041","section_id":"hsk2s2s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 大卫篮球打得比小王好。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk2s2q042","section_id":"hsk2s2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 大卫每天几点起床？(Dàwèi měi tiān jǐ diǎn qǐchuáng?)","payload":{"options":[{"order":0,"content":"A. 五点 (wǔ diǎn)","isCorrect":false},{"order":1,"content":"B. 六点 (liù diǎn)","isCorrect":true},{"order":2,"content":"C. 七点 (qī diǎn)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk2s2q043","section_id":"hsk2s2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 这几天他们为什么没去打球？(Zhè jǐ tiān tāmen wèi shénme méi qù dǎ qiú?)","payload":{"options":[{"order":0,"content":"A. 快要考试了 (kuàiyào kǎoshì le)","isCorrect":true},{"order":1,"content":"B. 天气不好 (tiānqì bù hǎo)","isCorrect":false},{"order":2,"content":"C. 大卫生病了 (Dàwèi shēngbìng le)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk2s2q044","section_id":"hsk2s2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 他们在哪儿准备考试？(Tāmen zài nǎr zhǔnbèi kǎoshì?)","payload":{"options":[{"order":0,"content":"A. 饭馆 (fànguǎn)","isCorrect":false},{"order":1,"content":"B. 家里 (jiā li)","isCorrect":false},{"order":2,"content":"C. 教室 (jiàoshì)","isCorrect":true}]},"question_order":6,"points":1},
  {"id":"hsk2s2q045","section_id":"hsk2s2s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Zhè zhāng chuáng hěn shū ( fu ).\n这张床很舒（..........）。","payload":{"answerKey":"服","pinyinHint":"fu"},"question_order":1,"points":1},
  {"id":"hsk2s2q046","section_id":"hsk2s2s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Wǒ de ( ài ) hào shì yóuyǒng.\n我的（..........）好是游泳。","payload":{"answerKey":"爱","pinyinHint":"ài"},"question_order":2,"points":1},
  {"id":"hsk2s2q047","section_id":"hsk2s2s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Tā ( suī ) rán hěn lèi, dànshì hěn kuàilè.\n他（..........）然很累，但是很快乐。","payload":{"answerKey":"虽","pinyinHint":"suī"},"question_order":3,"points":1},
  {"id":"hsk2s2q048","section_id":"hsk2s2s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Wǒ jiā lí xuéxiào hěn ( jìn ).\n我家离学校很（..........）。","payload":{"answerKey":"近","pinyinHint":"jìn"},"question_order":4,"points":1},
  {"id":"hsk2s2q049","section_id":"hsk2s2s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Míngtiān jiùyào kǎo ( shì ) le.\n明天就要考（..........）了。","payload":{"answerKey":"试","pinyinHint":"shì"},"question_order":5,"points":1},
  {"id":"hsk2s2q050","section_id":"hsk2s2s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 50–70 chữ Hán giới thiệu sở thích của bạn.\nGợi ý dùng: 爱好、……得……、比、一……就……、虽然……但是……","payload":{"rubric":"Viết đoạn văn khoảng 50–70 chữ Hán giới thiệu sở thích. Khuyến khích dùng 爱好、……得……、比、一……就……、虽然……但是…….\n\nBài viết mẫu trong tài liệu (tham khảo): 我的爱好是运动，篮球、足球、游泳什么的，我都喜欢。我每天一下课就去打篮球。我篮球打得不错，比我哥哥打得好。虽然运动很累，但是我很快乐。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk2stage2assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 2 Chặng 2 seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk2stage2assessment20261218'
  ) <> 50 THEN
    RAISE EXCEPTION 'HSK 2 Chặng 2 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk2s2s01', 20),
      ('hsk2s2s02', 8),
      ('hsk2s2s03', 5),
      ('hsk2s2s04', 5),
      ('hsk2s2s05', 6),
      ('hsk2s2s06', 5),
      ('hsk2s2s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 2 Chặng 2 seed has an unexpected question distribution';
  END IF;
END
$verify$;
