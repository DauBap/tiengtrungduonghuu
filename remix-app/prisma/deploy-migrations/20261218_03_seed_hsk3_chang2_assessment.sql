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
    WHERE "id" = 'hsk3c2assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 3 – Chặng 2 (Bài 7–12)')
  ) THEN
    RAISE EXCEPTION 'HSK 3 Chặng 2 assessment already exists; refusing to duplicate it';
  END IF;

  LOCK TABLE "Lesson", "CourseReviewSet", "CourseAssessment" IN SHARE ROW EXCLUSIVE MODE;

  SELECT "order"
  INTO v_order
  FROM "CourseAssessment"
  WHERE "id" = 'hsk3c3assessment20261218' AND "courseId" = v_course_id;

  IF v_order IS NULL THEN
    RAISE EXCEPTION 'HSK 3 Chặng 3 must exist before inserting Chặng 2';
  END IF;

  UPDATE "Lesson" SET "order" = "order" + 1 WHERE "courseId" = v_course_id AND "order" >= v_order;
  UPDATE "CourseReviewSet" SET "order" = "order" + 1 WHERE "courseId" = v_course_id AND "order" >= v_order;
  UPDATE "CourseAssessment" SET "order" = "order" + 1 WHERE "courseId" = v_course_id AND "order" >= v_order;

  INSERT INTO "CourseAssessment" (
    "id", "courseId", "createdById", "title", "description", "status",
    "order", "settings", "createdAt", "updatedAt"
  )
  VALUES (
    'hsk3c2assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 3 – Chặng 2 (Bài 7–12)',
    $description$50 câu · 60 phút. Phạm vi: Bài 7–12, Giáo trình New HSK 3, dùng thêm từ bài 1–6 và HSK 1–2.

Ngữ pháp: câu liên động; 比……更……; bổ ngữ trình độ (……极了); 不但……而且……; bổ ngữ xu hướng mở rộng; từ li hợp; bổ ngữ thời lượng; ……以前/以后; 为了; bổ ngữ khả năng; 越 A 越 B; câu chữ 把; 在……上; 还是/或者; 看来; 对……来说; 或者……或者……; 就 (chỉ phạm vi).$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk3c2s01', 'hsk3c2assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk3c2s02', 'hsk3c2assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk3c2s03', 'hsk3c2assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Đáp án trong tài liệu là đáp án tham khảo.', NULL, 3),
  ('hsk3c2s04', 'hsk3c2assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Đáp án trong tài liệu là đáp án tham khảo.', NULL, 4),
  ('hsk3c2s05', 'hsk3c2assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$我叫小林，是大学二年级的学生。以前我不太喜欢运动，身体也不太好，常常感冒发烧。上个月我生病住院了，在医院住了一个星期。出院以后，医生说我应该多锻炼。为了身体健康，我决定每天早上去跑步。开始的时候我只能跑十分钟，后来越跑越远，现在我能跑半个小时了。我还参加了学校的羽毛球比赛，得了第二名。对我来说，运动不但让身体更健康，而且让我心里很开心。

Pinyin:
Wǒ jiào Xiǎo Lín, shì dàxué èr niánjí de xuéshēng. Yǐqián wǒ bú tài xǐhuan yùndòng, shēntǐ yě bú tài hǎo, chángcháng gǎnmào fāshāo. Shàng ge yuè wǒ shēngbìng zhùyuàn le, zài yīyuàn zhùle yí ge xīngqī. Chūyuàn yǐhòu, yīshēng shuō wǒ yīnggāi duō duànliàn. Wèile shēntǐ jiànkāng, wǒ juédìng měi tiān zǎoshang qù pǎobù. Kāishǐ de shíhou wǒ zhǐ néng pǎo shí fēnzhōng, hòulái yuè pǎo yuè yuǎn, xiànzài wǒ néng pǎo bàn ge xiǎoshí le. Wǒ hái cānjiāle xuéxiào de yǔmáoqiú bǐsài, déle dì-èr míng. Duì wǒ lái shuō, yùndòng búdàn ràng shēntǐ gèng jiànkāng, érqiě ràng wǒ xīnlǐ hěn kāixīn.$stimulus$, 5),
  ('hsk3c2s06', 'hsk3c2assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk3c2s07', 'hsk3c2assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk3c2q001","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “健康” là:","payload":{"options":[{"order":0,"content":"A. jiānkāng","isCorrect":false},{"order":1,"content":"B. jiànkāng","isCorrect":true},{"order":2,"content":"C. jiànkàng","isCorrect":false},{"order":3,"content":"D. jiǎnkāng","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk3c2q002","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Nghĩa của từ “习惯” (xíguàn) là:","payload":{"options":[{"order":0,"content":"A. Quyết định","isCorrect":false},{"order":1,"content":"B. Kinh nghiệm","isCorrect":false},{"order":2,"content":"C. Thói quen","isCorrect":true},{"order":3,"content":"D. Sở thích","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk3c2q003","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “cố gắng”?","payload":{"options":[{"order":0,"content":"A. 认真 (rènzhēn)","isCorrect":false},{"order":1,"content":"B. 清楚 (qīngchu)","isCorrect":false},{"order":2,"content":"C. 明白 (míngbai)","isCorrect":false},{"order":3,"content":"D. 努力 (nǔlì)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk3c2q004","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. 我想___了，他叫李文。\nWǒ xiǎng ___ le, tā jiào Lǐ Wén.","payload":{"options":[{"order":0,"content":"A. 下来 (xialai)","isCorrect":false},{"order":1,"content":"B. 起来 (qilai)","isCorrect":true},{"order":2,"content":"C. 出来 (chulai)","isCorrect":false},{"order":3,"content":"D. 过来 (guolai)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk3c2q005","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. 那条裙子比这条___好看。\nNà tiáo qúnzi bǐ zhè tiáo ___ hǎokàn.","payload":{"options":[{"order":0,"content":"A. 很 (hěn)","isCorrect":false},{"order":1,"content":"B. 非常 (fēicháng)","isCorrect":false},{"order":2,"content":"C. 更 (gèng)","isCorrect":true},{"order":3,"content":"D. 太 (tài)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk3c2q006","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 他不但会唱歌，___唱得很好听。\nTā búdàn huì chàng gē, ___ chàng de hěn hǎotīng.","payload":{"options":[{"order":0,"content":"A. 但是 (dànshì)","isCorrect":false},{"order":1,"content":"B. 所以 (suǒyǐ)","isCorrect":false},{"order":2,"content":"C. 因为 (yīnwèi)","isCorrect":false},{"order":3,"content":"D. 而且 (érqiě)","isCorrect":true}]},"question_order":6,"points":1},
  {"id":"hsk3c2q007","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 这个西瓜甜极___。\nZhège xīguā tián jí ___.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":true},{"order":1,"content":"B. 的 (de)","isCorrect":false},{"order":2,"content":"C. 着 (zhe)","isCorrect":false},{"order":3,"content":"D. 过 (guo)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk3c2q008","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. 我昨天游了一个小时的___。\nWǒ zuótiān yóule yí ge xiǎoshí de ___.","payload":{"options":[{"order":0,"content":"A. 着 (zhe)","isCorrect":false},{"order":1,"content":"B. 泳 (yǒng)","isCorrect":true},{"order":2,"content":"C. 的 (de)","isCorrect":false},{"order":3,"content":"D. 过 (guo)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk3c2q009","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 我等了你半个小时___，你怎么还不来？\nWǒ děngle nǐ bàn ge xiǎoshí ___, nǐ zěnme hái bù lái?","payload":{"options":[{"order":0,"content":"A. 的 (de)","isCorrect":false},{"order":1,"content":"B. 过 (guo)","isCorrect":false},{"order":2,"content":"C. 了 (le)","isCorrect":true},{"order":3,"content":"D. 着 (zhe)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk3c2q010","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 睡觉___，别玩儿手机了。\nShuìjiào ___, bié wánr shǒujī le.","payload":{"options":[{"order":0,"content":"A. 以后 (yǐhòu)","isCorrect":false},{"order":1,"content":"B. 前面 (qiánmiàn)","isCorrect":false},{"order":2,"content":"C. 后面 (hòumiàn)","isCorrect":false},{"order":3,"content":"D. 以前 (yǐqián)","isCorrect":true}]},"question_order":10,"points":1},
  {"id":"hsk3c2q011","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. ___身体健康，他每天都锻炼。\n___ shēntǐ jiànkāng, tā měi tiān dōu duànliàn.","payload":{"options":[{"order":0,"content":"A. 为了 (wèile)","isCorrect":true},{"order":1,"content":"B. 因为 (yīnwèi)","isCorrect":false},{"order":2,"content":"C. 如果 (rúguǒ)","isCorrect":false},{"order":3,"content":"D. 虽然 (suīrán)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk3c2q012","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 老师说得太快了，我听不___。\nLǎoshī shuō de tài kuài le, wǒ tīng bu ___.","payload":{"options":[{"order":0,"content":"A. 完 (wán)","isCorrect":false},{"order":1,"content":"B. 懂 (dǒng)","isCorrect":true},{"order":2,"content":"C. 好 (hǎo)","isCorrect":false},{"order":3,"content":"D. 到 (dào)","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk3c2q013","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 雨越下___大。\nYǔ yuè xià ___ dà.","payload":{"options":[{"order":0,"content":"A. 很 (hěn)","isCorrect":false},{"order":1,"content":"B. 更 (gèng)","isCorrect":false},{"order":2,"content":"C. 越 (yuè)","isCorrect":true},{"order":3,"content":"D. 都 (dōu)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk3c2q014","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 请你___空调关上。\nQǐng nǐ ___ kōngtiáo guānshang.","payload":{"options":[{"order":0,"content":"A. 被 (bèi)","isCorrect":false},{"order":1,"content":"B. 给 (gěi)","isCorrect":false},{"order":2,"content":"C. 在 (zài)","isCorrect":false},{"order":3,"content":"D. 把 (bǎ)","isCorrect":true}]},"question_order":14,"points":1},
  {"id":"hsk3c2q015","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 他___学习上很努力。\nTā ___ xuéxí shang hěn nǔlì.","payload":{"options":[{"order":0,"content":"A. 在 (zài)","isCorrect":true},{"order":1,"content":"B. 从 (cóng)","isCorrect":false},{"order":2,"content":"C. 把 (bǎ)","isCorrect":false},{"order":3,"content":"D. 往 (wǎng)","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk3c2q016","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 你喝咖啡___喝茶？\nNǐ hē kāfēi ___ hē chá?","payload":{"options":[{"order":0,"content":"A. 或者 (huòzhě)","isCorrect":false},{"order":1,"content":"B. 还是 (háishi)","isCorrect":true},{"order":2,"content":"C. 和 (hé)","isCorrect":false},{"order":3,"content":"D. 但是 (dànshì)","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk3c2q017","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 他今天没来上课，___是生病了。\nTā jīntiān méi lái shàngkè, ___ shì shēngbìng le.","payload":{"options":[{"order":0,"content":"A. 起来 (qǐlái)","isCorrect":false},{"order":1,"content":"B. 后来 (hòulái)","isCorrect":false},{"order":2,"content":"C. 看来 (kànlái)","isCorrect":true},{"order":3,"content":"D. 出来 (chūlái)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk3c2q018","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. ___我___说，数学太难了。\n___ wǒ ___ shuō, shùxué tài nán le.","payload":{"options":[{"order":0,"content":"A. 从……来","isCorrect":false},{"order":1,"content":"B. 在……上","isCorrect":false},{"order":2,"content":"C. 把……来","isCorrect":false},{"order":3,"content":"D. 对……来","isCorrect":true}]},"question_order":18,"points":1},
  {"id":"hsk3c2q019","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 星期六我___去公园，___在家看书。\nXīngqīliù wǒ ___ qù gōngyuán, ___ zài jiā kàn shū.","payload":{"options":[{"order":0,"content":"A. 或者……或者……","isCorrect":true},{"order":1,"content":"B. 还是……还是……","isCorrect":false},{"order":2,"content":"C. 越……越……","isCorrect":false},{"order":3,"content":"D. 又……又……","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk3c2q020","section_id":"hsk3c2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 我们班___他一个人去过中国。\nWǒmen bān ___ tā yí ge rén qùguo Zhōngguó.","payload":{"options":[{"order":0,"content":"A. 才 (cái)","isCorrect":false},{"order":1,"content":"B. 就 (jiù)","isCorrect":true},{"order":2,"content":"C. 都 (dōu)","isCorrect":false},{"order":3,"content":"D. 也 (yě)","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk3c2q021","section_id":"hsk3c2s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 更 (gèng) / 比 (bǐ) / 那条裙子 (nà tiáo qúnzi) / 这条 (zhè tiáo) / 好看 (hǎokàn)","payload":{"orderedTokens":["那条裙子","比","这条","更","好看"]},"question_order":1,"points":1},
  {"id":"hsk3c2q022","section_id":"hsk3c2s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 便宜 (piányi) / 好看 (hǎokàn) / 这双鞋 (zhè shuāng xié) / 不但 (búdàn) / 而且 (érqiě)","payload":{"orderedTokens":["这双鞋","不但","便宜","而且","好看"]},"question_order":2,"points":1},
  {"id":"hsk3c2q023","section_id":"hsk3c2s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 为了 (wèile) / 他 (tā) / 锻炼 (duànliàn) / 健康 (jiànkāng) / 每天都 (měi tiān dōu)","payload":{"orderedTokens":["为了","健康","他","每天都","锻炼"]},"question_order":3,"points":1},
  {"id":"hsk3c2q024","section_id":"hsk3c2s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 听不懂 (tīng bu dǒng) / 我 (wǒ) / 老师的话 (lǎoshī de huà)","payload":{"orderedTokens":["我","听不懂","老师的话"]},"question_order":4,"points":1},
  {"id":"hsk3c2q025","section_id":"hsk3c2s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 越 (yuè) / 越 (yuè) / 下 (xià) / 雨 (yǔ) / 大 (dà)","payload":{"orderedTokens":["雨","越","下","越","大"]},"question_order":5,"points":1},
  {"id":"hsk3c2q026","section_id":"hsk3c2s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 把 (bǎ) / 请 (qǐng) / 关上 (guānshang) / 空调 (kōngtiáo)","payload":{"orderedTokens":["请","把","空调","关上"]},"question_order":6,"points":1},
  {"id":"hsk3c2q027","section_id":"hsk3c2s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 来说 (lái shuō) / 对 (duì) / 我 (wǒ) / 很难 (hěn nán) / 数学 (shùxué)","payload":{"orderedTokens":["对","我","来说","数学","很难"]},"question_order":7,"points":1},
  {"id":"hsk3c2q028","section_id":"hsk3c2s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 或者 (huòzhě) / 或者 (huòzhě) / 星期六 (xīngqīliù) / 我 (wǒ) / 去公园 (qù gōngyuán) / 在家看书 (zài jiā kàn shū)","payload":{"orderedTokens":["星期六","我","或者","去公园","或者","在家看书"]},"question_order":8,"points":1},
  {"id":"hsk3c2q029","section_id":"hsk3c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 我上个星期发烧了，住了三天院。\n(Wǒ shàng ge xīngqī fāshāo le, zhùle sān tiān yuàn.)","payload":{"answerKey":"Tuần trước tôi bị sốt, nằm viện ba ngày."},"question_order":1,"points":1},
  {"id":"hsk3c2q030","section_id":"hsk3c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 他每天早上起床以后，都要跑半个小时步。\n(Tā měi tiān zǎoshang qǐchuáng yǐhòu, dōu yào pǎo bàn ge xiǎoshí bù.)","payload":{"answerKey":"Mỗi sáng sau khi ngủ dậy, anh ấy đều chạy bộ nửa tiếng."},"question_order":2,"points":1},
  {"id":"hsk3c2q031","section_id":"hsk3c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 为了提高汉语水平，他每天都认真复习。\n(Wèile tígāo Hànyǔ shuǐpíng, tā měi tiān dōu rènzhēn fùxí.)","payload":{"answerKey":"Để nâng cao trình độ tiếng Trung, ngày nào anh ấy cũng ôn tập chăm chỉ."},"question_order":3,"points":1},
  {"id":"hsk3c2q032","section_id":"hsk3c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 这个问题太难了，看来我没办法解决。\n(Zhège wèntí tài nán le, kànlái wǒ méi bànfǎ jiějué.)","payload":{"answerKey":"Vấn đề này khó quá, xem ra tôi không có cách nào giải quyết."},"question_order":4,"points":1},
  {"id":"hsk3c2q033","section_id":"hsk3c2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 对我来说，秋天是最舒服的季节，不冷也不热。\n(Duì wǒ lái shuō, qiūtiān shì zuì shūfu de jìjié, bù lěng yě bú rè.)","payload":{"answerKey":"Đối với tôi, mùa thu là mùa dễ chịu nhất, không lạnh cũng không nóng."},"question_order":5,"points":1},
  {"id":"hsk3c2q034","section_id":"hsk3c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Chiếc váy này đắt hơn chiếc kia 50 tệ.","payload":{"answerKey":"这条裙子比那条贵五十块。"},"question_order":1,"points":1},
  {"id":"hsk3c2q035","section_id":"hsk3c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Anh ấy không những học giỏi mà còn chơi thể thao rất giỏi.","payload":{"answerKey":"他不但学习很好，而且体育也很好。"},"question_order":2,"points":1},
  {"id":"hsk3c2q036","section_id":"hsk3c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Tôi đã học tiếng Trung được hai năm rồi.","payload":{"answerKey":"我学了两年汉语了。","acceptedAnswers":["我学汉语学了两年了。"]},"question_order":3,"points":1},
  {"id":"hsk3c2q037","section_id":"hsk3c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Bài tập này bạn có làm xong được không? (dùng bổ ngữ khả năng)","payload":{"answerKey":"这个作业你做得完吗？"},"question_order":4,"points":1},
  {"id":"hsk3c2q038","section_id":"hsk3c2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Bạn trả lại sách cho tôi nhé. (dùng câu chữ 把)","payload":{"answerKey":"你把书还给我吧。"},"question_order":5,"points":1},
  {"id":"hsk3c2q039","section_id":"hsk3c2s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 小林以前很喜欢运动。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk3c2q040","section_id":"hsk3c2s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 小林在医院住了一个星期。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk3c2q041","section_id":"hsk3c2s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 小林现在只能跑十分钟。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk3c2q042","section_id":"hsk3c2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 小林为什么开始跑步？(Xiǎo Lín wèi shénme kāishǐ pǎobù?)","payload":{"options":[{"order":0,"content":"A. 为了身体健康 (wèile shēntǐ jiànkāng)","isCorrect":true},{"order":1,"content":"B. 为了参加比赛 (wèile cānjiā bǐsài)","isCorrect":false},{"order":2,"content":"C. 朋友让他跑 (péngyou ràng tā pǎo)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk3c2q043","section_id":"hsk3c2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 小林参加了什么比赛？(Xiǎo Lín cānjiāle shénme bǐsài?)","payload":{"options":[{"order":0,"content":"A. 网球 (wǎngqiú)","isCorrect":false},{"order":1,"content":"B. 羽毛球 (yǔmáoqiú)","isCorrect":true},{"order":2,"content":"C. 篮球 (lánqiú)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk3c2q044","section_id":"hsk3c2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 小林得了第几名？(Xiǎo Lín déle dì jǐ míng?)","payload":{"options":[{"order":0,"content":"A. 第一名 (dì-yī míng)","isCorrect":false},{"order":1,"content":"B. 第二名 (dì-èr míng)","isCorrect":true},{"order":2,"content":"C. 第三名 (dì-sān míng)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk3c2q045","section_id":"hsk3c2s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Wǒ yǒu yí ge hǎo xí (guàn).\n我有一个好习（..........）。","payload":{"answerKey":"惯","pinyinHint":"guàn"},"question_order":1,"points":1},
  {"id":"hsk3c2q046","section_id":"hsk3c2s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Zhè tiáo qún (zi) hěn hǎokàn.\n这条裙（..........）很好看。","payload":{"answerKey":"子","pinyinHint":"zi"},"question_order":2,"points":1},
  {"id":"hsk3c2q047","section_id":"hsk3c2s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Tā gǎn (mào) le, zài jiā xiūxi.\n他感（..........）了，在家休息。","payload":{"answerKey":"冒","pinyinHint":"mào"},"question_order":3,"points":1},
  {"id":"hsk3c2q048","section_id":"hsk3c2s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Xuéxí yào rèn (zhēn).\n学习要认（..........）。","payload":{"answerKey":"真","pinyinHint":"zhēn"},"question_order":4,"points":1},
  {"id":"hsk3c2q049","section_id":"hsk3c2s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Zhège jì (jié) tiānqì biànhuà hěn kuài.\n这个季（..........）天气变化很快。","payload":{"answerKey":"节","pinyinHint":"jié"},"question_order":5,"points":1},
  {"id":"hsk3c2q050","section_id":"hsk3c2s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 60–80 chữ Hán về thói quen rèn luyện sức khỏe của bạn.\nGợi ý dùng: 为了、不但……而且……、越来越、比……更……、对……来说","payload":{"rubric":"Chấm thủ công: khoảng 60–80 chữ Hán; mô tả thói quen rèn luyện sức khỏe; nội dung có nghĩa và dùng cấu trúc phù hợp. Gợi ý: 为了、不但……而且……、越来越、比……更……、对……来说。\n\nBài viết mẫu trong tài liệu (tham khảo): 以前我不喜欢运动，常常感冒。为了身体健康，我决定每天早上去跑步。开始的时候我只能跑十分钟，现在我能跑半个小时了。运动不但让我的身体越来越好，而且让我心里很开心。对我来说，现在的生活比以前更健康了。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk3c2assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 3 Chặng 2 seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk3c2assessment20261218'
  ) <> 50 THEN
    RAISE EXCEPTION 'HSK 3 Chặng 2 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk3c2s01', 20),
      ('hsk3c2s02', 8),
      ('hsk3c2s03', 5),
      ('hsk3c2s04', 5),
      ('hsk3c2s05', 6),
      ('hsk3c2s06', 5),
      ('hsk3c2s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 3 Chặng 2 seed has an unexpected question distribution';
  END IF;
END
$verify$;
