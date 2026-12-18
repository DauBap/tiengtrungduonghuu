DO $seed$
DECLARE
  v_course_id TEXT;
  v_course_count INTEGER;
  v_order INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER, MIN("id")
  INTO v_course_count, v_course_id
  FROM "Course"
  WHERE "code" = 'HSK4-3.0';

  IF v_course_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one HSK4-3.0 course, found %', v_course_count;
  END IF;

  LOCK TABLE "Lesson", "CourseReviewSet", "CourseAssessment" IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (
    SELECT 1
    FROM "CourseAssessment"
    WHERE "id" = 'hsk4stage2assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 4 – Chặng 2 (Bài 6–10)')
  ) THEN
    RAISE EXCEPTION 'HSK 4 Chặng 2 assessment already exists; refusing to duplicate it';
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
    'hsk4stage2assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 4 – Chặng 2 (Bài 6–10)',
    $description$50 câu · 60 phút. Phạm vi: Bài 6–10 Giáo trình New HSK 4上 (新HSK教程4上), kèm kiến thức Bài 1–5 và từ vựng HSK 1–3.

Ngữ pháp: 厉害, （没）有什么（好）×的, 偶尔, ……，好……, 在……方面, 既然……就……, 拿……来说, 使, 不管……都/也……, ……，否则……, 跟……相比, 有A有B, 尽管……但是/可是……, 此, 从来, 说什么也得×, 有的是, 而, 再次.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk4s2s01', 'hsk4stage2assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk4s2s02', 'hsk4stage2assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk4s2s03', 'hsk4stage2assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk4s2s04', 'hsk4stage2assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk4s2s05', 'hsk4stage2assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$王丽是一名护士，工作非常辛苦，有时候忙得没时间吃饭。上个月她咳嗽得很厉害，医生让她好好休息几天。既然有时间，她就和丈夫去了郊区。跟城市相比，郊区的空气好多了，风景也很美。他们一边走一边聊天，有说有笑，非常开心。尽管只玩了两天，但是王丽觉得身体好多了。回来以后，她对同事说：“不管工作多忙，都要偶尔出去走走，否则身体会受不了的。”$stimulus$, 5),
  ('hsk4s2s06', 'hsk4stage2assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk4s2s07', 'hsk4stage2assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk4s2q001","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “咳嗽” là:","payload":{"options":[{"order":0,"content":"A. késou","isCorrect":true},{"order":1,"content":"B. kěsou","isCorrect":false},{"order":2,"content":"C. késōu","isCorrect":false},{"order":3,"content":"D. kēsòu","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk4s2q002","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. 他头疼得很___，今天不能来上课了。","payload":{"options":[{"order":0,"content":"A. 历害","isCorrect":false},{"order":1,"content":"B. 利害","isCorrect":false},{"order":2,"content":"C. 严害","isCorrect":false},{"order":3,"content":"D. 厉害","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk4s2q003","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “ngoại ô”?","payload":{"options":[{"order":0,"content":"A. 城市","isCorrect":false},{"order":1,"content":"B. 郊区","isCorrect":true},{"order":2,"content":"C. 风景","isCorrect":false},{"order":3,"content":"D. 附近","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk4s2q004","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “kinh nghiệm”?","payload":{"options":[{"order":0,"content":"A. 经过","isCorrect":false},{"order":1,"content":"B. 经常","isCorrect":false},{"order":2,"content":"C. 经验","isCorrect":true},{"order":3,"content":"D. 经济","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s2q005","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. 一点儿小事，这有什么好哭___？","payload":{"options":[{"order":0,"content":"A. 了","isCorrect":false},{"order":1,"content":"B. 吗","isCorrect":false},{"order":2,"content":"C. 呢","isCorrect":false},{"order":3,"content":"D. 的","isCorrect":true}]},"question_order":5,"points":1},
  {"id":"hsk4s2q006","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 我不常去公园，___周末去跑跑步。","payload":{"options":[{"order":0,"content":"A. 偶尔","isCorrect":true},{"order":1,"content":"B. 经常","isCorrect":false},{"order":2,"content":"C. 一直","isCorrect":false},{"order":3,"content":"D. 总是","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk4s2q007","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 你把地址发给我，___我明天去找你。","payload":{"options":[{"order":0,"content":"A. 才","isCorrect":false},{"order":1,"content":"B. 就","isCorrect":false},{"order":2,"content":"C. 好","isCorrect":true},{"order":3,"content":"D. 再","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk4s2q008","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. ___你已经决定了，就去做吧。","payload":{"options":[{"order":0,"content":"A. 不管","isCorrect":false},{"order":1,"content":"B. 既然","isCorrect":true},{"order":2,"content":"C. 尽管","isCorrect":false},{"order":3,"content":"D. 虽然","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk4s2q009","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. ___我来说，我最喜欢秋天。","payload":{"options":[{"order":0,"content":"A. 对","isCorrect":false},{"order":1,"content":"B. 拿","isCorrect":true},{"order":2,"content":"C. 把","isCorrect":false},{"order":3,"content":"D. 跟","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk4s2q010","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 这次旅行___我认识了很多新朋友。","payload":{"options":[{"order":0,"content":"A. 让得","isCorrect":false},{"order":1,"content":"B. 被","isCorrect":false},{"order":2,"content":"C. 把","isCorrect":false},{"order":3,"content":"D. 使","isCorrect":true}]},"question_order":10,"points":1},
  {"id":"hsk4s2q011","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. ___天气怎么样，我们明天都要去。","payload":{"options":[{"order":0,"content":"A. 不管","isCorrect":true},{"order":1,"content":"B. 既然","isCorrect":false},{"order":2,"content":"C. 尽管","isCorrect":false},{"order":3,"content":"D. 要是","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk4s2q012","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 快点儿走，___就来不及了。","payload":{"options":[{"order":0,"content":"A. 而且","isCorrect":false},{"order":1,"content":"B. 于是","isCorrect":false},{"order":2,"content":"C. 否则","isCorrect":true},{"order":3,"content":"D. 不过","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk4s2q013","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. ___去年相比，今年的气温高多了。","payload":{"options":[{"order":0,"content":"A. 比较","isCorrect":false},{"order":1,"content":"B. 比","isCorrect":false},{"order":2,"content":"C. 对","isCorrect":false},{"order":3,"content":"D. 跟","isCorrect":true}]},"question_order":13,"points":1},
  {"id":"hsk4s2q014","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 晚会上大家有说___笑，非常热闹。","payload":{"options":[{"order":0,"content":"A. 和","isCorrect":false},{"order":1,"content":"B. 有","isCorrect":true},{"order":2,"content":"C. 也","isCorrect":false},{"order":3,"content":"D. 又","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk4s2q015","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. ___今天很累，但是他还是去上课了。","payload":{"options":[{"order":0,"content":"A. 尽管","isCorrect":true},{"order":1,"content":"B. 不管","isCorrect":false},{"order":2,"content":"C. 既然","isCorrect":false},{"order":3,"content":"D. 不但","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk4s2q016","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 他___没去过上海。","payload":{"options":[{"order":0,"content":"A. 偶尔","isCorrect":false},{"order":1,"content":"B. 已经","isCorrect":false},{"order":2,"content":"C. 从来","isCorrect":true},{"order":3,"content":"D. 刚才","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk4s2q017","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 这件事我说什么___得今天做完。","payload":{"options":[{"order":0,"content":"A. 还","isCorrect":false},{"order":1,"content":"B. 也","isCorrect":true},{"order":2,"content":"C. 就","isCorrect":false},{"order":3,"content":"D. 才","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk4s2q018","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 别着急，我们的时间___。","payload":{"options":[{"order":0,"content":"A. 很有","isCorrect":false},{"order":1,"content":"B. 有很多的","isCorrect":false},{"order":2,"content":"C. 是有的","isCorrect":false},{"order":3,"content":"D. 有的是","isCorrect":true}]},"question_order":18,"points":1},
  {"id":"hsk4s2q019","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 哥哥很喜欢运动，___妹妹喜欢看书。","payload":{"options":[{"order":0,"content":"A. 于是","isCorrect":false},{"order":1,"content":"B. 所以","isCorrect":false},{"order":2,"content":"C. 而","isCorrect":true},{"order":3,"content":"D. 因为","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk4s2q020","section_id":"hsk4s2s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 欢迎大家___来我们学校！","payload":{"options":[{"order":0,"content":"A. 再次","isCorrect":true},{"order":1,"content":"B. 再说","isCorrect":false},{"order":2,"content":"C. 再也","isCorrect":false},{"order":3,"content":"D. 又次","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk4s2q021","section_id":"hsk4s2s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 咳嗽 / 他 / 很厉害 / 得","payload":{"orderedTokens":["他","咳嗽","得","很厉害"]},"question_order":1,"points":1},
  {"id":"hsk4s2q022","section_id":"hsk4s2s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 没有什么 / 这件事 / 的 / 好担心","payload":{"orderedTokens":["这件事","没有什么","好担心","的"]},"question_order":2,"points":1},
  {"id":"hsk4s2q023","section_id":"hsk4s2s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 既然 / 就 / 你不舒服 / 在家休息吧","payload":{"orderedTokens":["既然","你不舒服","就","在家休息吧"]},"question_order":3,"points":1},
  {"id":"hsk4s2q024","section_id":"hsk4s2s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 方面 / 在学习 / 他给了我 / 很多帮助","payload":{"orderedTokens":["在学习方面","他给了我","很多帮助"]},"question_order":4,"points":1},
  {"id":"hsk4s2q025","section_id":"hsk4s2s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 不管 / 都 / 多忙 / 他每天 / 去跑步","payload":{"orderedTokens":["不管","多忙","他每天","都","去跑步"]},"question_order":5,"points":1},
  {"id":"hsk4s2q026","section_id":"hsk4s2s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 跟城市 / 相比 / 好多了 / 郊区的空气","payload":{"orderedTokens":["跟城市","相比","郊区的空气","好多了"]},"question_order":6,"points":1},
  {"id":"hsk4s2q027","section_id":"hsk4s2s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 尽管 / 但是 / 他很累 / 还是把作业写完了","payload":{"orderedTokens":["尽管","他很累","但是","还是把作业写完了"]},"question_order":7,"points":1},
  {"id":"hsk4s2q028","section_id":"hsk4s2s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 有的是 / 我们 / 时间 / 不用着急","payload":{"orderedTokens":["我们","有的是","时间","不用着急"]},"question_order":8,"points":1},
  {"id":"hsk4s2q029","section_id":"hsk4s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 拿我来说，我偶尔也会去郊区看看风景。","payload":{"answerKey":"Lấy tôi làm ví dụ, thỉnh thoảng tôi cũng đi ra ngoại ô ngắm cảnh."},"question_order":1,"points":1},
  {"id":"hsk4s2q030","section_id":"hsk4s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 经常运动能使人身体健康，心情也好。","payload":{"answerKey":"Thường xuyên vận động giúp cơ thể khỏe mạnh, tâm trạng cũng tốt."},"question_order":2,"points":1},
  {"id":"hsk4s2q031","section_id":"hsk4s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 你最好早点儿出发，否则会迟到的。","payload":{"answerKey":"Bạn nên xuất phát sớm một chút, nếu không sẽ bị muộn đấy."},"question_order":3,"points":1},
  {"id":"hsk4s2q032","section_id":"hsk4s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 他是一个很幽默的人，大家都很喜欢跟他聊天。","payload":{"answerKey":"Anh ấy là một người rất hài hước, mọi người đều rất thích nói chuyện với anh ấy."},"question_order":4,"points":1},
  {"id":"hsk4s2q033","section_id":"hsk4s2s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 我们要节约用水，不要浪费。","payload":{"answerKey":"Chúng ta phải tiết kiệm nước, đừng lãng phí."},"question_order":5,"points":1},
  {"id":"hsk4s2q034","section_id":"hsk4s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Dù xảy ra chuyện gì, tôi cũng sẽ giúp bạn.","payload":{"answerKey":"不管发生什么事，我都会帮你。"},"question_order":1,"points":1},
  {"id":"hsk4s2q035","section_id":"hsk4s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Đã như vậy thì chúng ta đi thôi.","payload":{"answerKey":"既然这样，我们就走吧。"},"question_order":2,"points":1},
  {"id":"hsk4s2q036","section_id":"hsk4s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. So với năm ngoái, năm nay nóng hơn nhiều.","payload":{"answerKey":"跟去年相比，今年热多了。"},"question_order":3,"points":1},
  {"id":"hsk4s2q037","section_id":"hsk4s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Tôi chưa bao giờ đến Bắc Kinh.","payload":{"answerKey":"我从来没去过北京。"},"question_order":4,"points":1},
  {"id":"hsk4s2q038","section_id":"hsk4s2s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Anh ấy thỉnh thoảng cũng xem phim.","payload":{"answerKey":"他偶尔也看电影。"},"question_order":5,"points":1},
  {"id":"hsk4s2q039","section_id":"hsk4s2s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 王丽是一名医生。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk4s2q040","section_id":"hsk4s2s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 王丽上个月咳嗽得很厉害。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk4s2q041","section_id":"hsk4s2s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 王丽是一个人去郊区的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk4s2q042","section_id":"hsk4s2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 郊区怎么样？","payload":{"options":[{"order":0,"content":"A. 空气好，风景美","isCorrect":true},{"order":1,"content":"B. 人很多","isCorrect":false},{"order":2,"content":"C. 很吵","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s2q043","section_id":"hsk4s2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 王丽在郊区玩了几天？","payload":{"options":[{"order":0,"content":"A. 一天","isCorrect":false},{"order":1,"content":"B. 两天","isCorrect":true},{"order":2,"content":"C. 一个星期","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk4s2q044","section_id":"hsk4s2s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 王丽觉得应该怎么样？","payload":{"options":[{"order":0,"content":"A. 每天都去郊区","isCorrect":false},{"order":1,"content":"B. 偶尔出去走走","isCorrect":true},{"order":2,"content":"C. 换一个工作","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk4s2q045","section_id":"hsk4s2s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Tā ( ké ) sou le hǎo jǐ tiān.\n他（..........）嗽了好几天。","payload":{"answerKey":"咳","pinyinHint":"ké"},"question_order":1,"points":1},
  {"id":"hsk4s2q046","section_id":"hsk4s2s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Dàjiā zài ménkǒu ( pái ) duì.\n大家在门口（..........）队。","payload":{"answerKey":"排","pinyinHint":"pái"},"question_order":2,"points":1},
  {"id":"hsk4s2q047","section_id":"hsk4s2s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Tā yǒu hěn duō gōngzuò jīng ( yàn ).\n他有很多工作经（..........）。","payload":{"answerKey":"验","pinyinHint":"yàn"},"question_order":3,"points":1},
  {"id":"hsk4s2q048","section_id":"hsk4s2s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Zhèlǐ de fēng ( jǐng ) zhēn měi!\n这里的风（..........）真美！","payload":{"answerKey":"景","pinyinHint":"jǐng"},"question_order":4,"points":1},
  {"id":"hsk4s2q049","section_id":"hsk4s2s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Wǒmen yào jié ( yuē ) yòng diàn.\n我们要节（..........）用电。","payload":{"answerKey":"约","pinyinHint":"yuē"},"question_order":5,"points":1},
  {"id":"hsk4s2q050","section_id":"hsk4s2s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 80–120 chữ Hán kể về một chuyến đi chơi cuối tuần để nghỉ ngơi, thư giãn.\nGợi ý dùng: 既然……就……、跟……相比、不管……都……、尽管……但是……、偶尔","payload":{"rubric":"Viết đoạn văn khoảng 80–120 chữ Hán kể về một chuyến đi chơi cuối tuần để nghỉ ngơi, thư giãn. Khuyến khích dùng 既然……就……、跟……相比、不管……都……、尽管……但是……、偶尔.\n\nBài viết mẫu trong tài liệu (tham khảo): 上个周末天气很好，既然不用上班，我就和朋友去了郊区。跟城市相比，郊区安静多了，空气也很新鲜。我们在河边走了走，还照了很多照片。中午我们在一家小饭馆吃饭，菜不贵，但是很好吃。尽管那天走了很多路，但是我一点儿也不觉得累。我觉得，不管工作多忙，都要偶尔出去放松一下。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk4stage2assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 4 Chặng 2 seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk4stage2assessment20261218'
  ) <> 50 THEN
    RAISE EXCEPTION 'HSK 4 Chặng 2 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk4s2s01', 20),
      ('hsk4s2s02', 8),
      ('hsk4s2s03', 5),
      ('hsk4s2s04', 5),
      ('hsk4s2s05', 6),
      ('hsk4s2s06', 5),
      ('hsk4s2s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 4 Chặng 2 seed has an unexpected question distribution';
  END IF;
END
$verify$;
