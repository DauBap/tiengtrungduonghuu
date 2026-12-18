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
    WHERE "id" = 'hsk4comprehensiveassessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra tổng hợp HSK 4 (Bài 1–20)')
  ) THEN
    RAISE EXCEPTION 'HSK 4 tổng hợp assessment already exists; refusing to duplicate it';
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
    'hsk4comprehensiveassessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra tổng hợp HSK 4 (Bài 1–20)',
    $description$90 câu · 120 phút. Phạm vi: toàn bộ 20 bài của Giáo trình New HSK 4上 và 4B (新HSK教程4上・4B), kèm từ vựng HSK 1–3.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":120,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk4s5s01', 'hsk4comprehensiveassessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–38 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk4s5s02', 'hsk4comprehensiveassessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 39–50 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk4s5s03', 'hsk4comprehensiveassessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 51–60 · Giáo viên chấm.', NULL, 3),
  ('hsk4s5s04', 'hsk4comprehensiveassessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 61–70 · Giáo viên chấm.', NULL, 4),
  ('hsk4s5s05', 'hsk4comprehensiveassessment20261218', 'Phần 5: Đọc hiểu', 'Câu 71–82 · Đọc hai ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$安妮是法国人，两年前她申请了中国一所大学的奖学金，来北京学习汉语。刚来的时候，她连“你好”都说不好，加上不习惯这里的天气，常常感冒。不过，她的中国同学非常热情，不仅经常帮她练习说汉语，而且带她去了很多地方。随着时间的过去，安妮的汉语一天比一天流利。现在，她不但能用汉语跟朋友聊天，还在一家公司找到了翻译的工作。她说：“尽管学汉语很辛苦，但是我觉得来中国是我做得最对的一件事。”

随着互联网的发展，人们的生活发生了很大的变化。拿购物来说，以前人们买东西要去商店，现在在网上就能买到。不管你在哪儿，只要用手机扫一下码就能支付，非常方便。然而，互联网也带来了一些问题。有的人每天上网的时间太长，甚至连睡觉的时间都没有了，这对身体很不好。还有的人在网上买了很多不需要的东西，浪费了很多钱。所以，我们既要用好互联网，又要注意不要用得太多。$stimulus$, 5),
  ('hsk4s5s06', 'hsk4comprehensiveassessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 83–89 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk4s5s07', 'hsk4comprehensiveassessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 90 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk4s5q001","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “签证” là:","payload":{"options":[{"order":0,"content":"A. qiānzhēng","isCorrect":false},{"order":1,"content":"B. qiānzhèng","isCorrect":true},{"order":2,"content":"C. qiánzhèng","isCorrect":false},{"order":3,"content":"D. qiǎnzhèng","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk4s5q002","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “尊重” là:","payload":{"options":[{"order":0,"content":"A. zūnzhōng","isCorrect":false},{"order":1,"content":"B. zúnzhòng","isCorrect":false},{"order":2,"content":"C. zūnchòng","isCorrect":false},{"order":3,"content":"D. zūnzhòng","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk4s5q003","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “thạc sĩ”?","payload":{"options":[{"order":0,"content":"A. 硕士","isCorrect":true},{"order":1,"content":"B. 博士","isCorrect":false},{"order":2,"content":"C. 护士","isCorrect":false},{"order":3,"content":"D. 学生","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk4s5q004","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “mật khẩu”?","payload":{"options":[{"order":0,"content":"A. 密切","isCorrect":false},{"order":1,"content":"B. 号码","isCorrect":false},{"order":2,"content":"C. 密码","isCorrect":true},{"order":3,"content":"D. 码头","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s5q005","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. Từ nào có nghĩa là “hài hước”?","payload":{"options":[{"order":0,"content":"A. 有趣","isCorrect":false},{"order":1,"content":"B. 开心","isCorrect":false},{"order":2,"content":"C. 可爱","isCorrect":false},{"order":3,"content":"D. 幽默","isCorrect":true}]},"question_order":5,"points":1},
  {"id":"hsk4s5q006","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. Từ nào có nghĩa là “lãng phí”?","payload":{"options":[{"order":0,"content":"A. 浪费","isCorrect":true},{"order":1,"content":"B. 节约","isCorrect":false},{"order":2,"content":"C. 花钱","isCorrect":false},{"order":3,"content":"D. 消费","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk4s5q007","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. Từ nào có nghĩa là “bánh trung thu”?","payload":{"options":[{"order":0,"content":"A. 面包","isCorrect":false},{"order":1,"content":"B. 月饼","isCorrect":true},{"order":2,"content":"C. 饺子","isCorrect":false},{"order":3,"content":"D. 蛋糕","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk4s5q008","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. Từ nào có nghĩa là “phỏng vấn”?","payload":{"options":[{"order":0,"content":"A. 考试","isCorrect":false},{"order":1,"content":"B. 笔试","isCorrect":false},{"order":2,"content":"C. 面试","isCorrect":true},{"order":3,"content":"D. 见面","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk4s5q009","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. Từ nào có nghĩa là “Internet”?","payload":{"options":[{"order":0,"content":"A. 互联网","isCorrect":true},{"order":1,"content":"B. 网站","isCorrect":false},{"order":2,"content":"C. 电脑","isCorrect":false},{"order":3,"content":"D. 手机","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk4s5q010","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. Từ nào có nghĩa là “nhà văn”?","payload":{"options":[{"order":0,"content":"A. 记者","isCorrect":false},{"order":1,"content":"B. 老师","isCorrect":false},{"order":2,"content":"C. 演员","isCorrect":false},{"order":3,"content":"D. 作家","isCorrect":true}]},"question_order":10,"points":1},
  {"id":"hsk4s5q011","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 你有___问题都可以问我。","payload":{"options":[{"order":0,"content":"A. 什么样","isCorrect":false},{"order":1,"content":"B. 哪","isCorrect":false},{"order":2,"content":"C. 任何","isCorrect":true},{"order":3,"content":"D. 每","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk4s5q012","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. ___科技的发展，我们的生活越来越方便。","payload":{"options":[{"order":0,"content":"A. 由于","isCorrect":false},{"order":1,"content":"B. 随着","isCorrect":true},{"order":2,"content":"C. 于是","isCorrect":false},{"order":3,"content":"D. 尽管","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk4s5q013","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 我很想去，___没有时间。","payload":{"options":[{"order":0,"content":"A. 于是","isCorrect":false},{"order":1,"content":"B. 而且","isCorrect":false},{"order":2,"content":"C. 甚至","isCorrect":false},{"order":3,"content":"D. 不过","isCorrect":true}]},"question_order":13,"points":1},
  {"id":"hsk4s5q014","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 他不仅会唱歌，___会跳舞。","payload":{"options":[{"order":0,"content":"A. 还","isCorrect":true},{"order":1,"content":"B. 才","isCorrect":false},{"order":2,"content":"C. 却","isCorrect":false},{"order":3,"content":"D. 就","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk4s5q015","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 他腿疼得很厉害，明天的比赛参加不___了。","payload":{"options":[{"order":0,"content":"A. 好","isCorrect":false},{"order":1,"content":"B. 到","isCorrect":false},{"order":2,"content":"C. 了","isCorrect":true},{"order":3,"content":"D. 着","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk4s5q016","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 这个房间___安静___干净。","payload":{"options":[{"order":0,"content":"A. 又……也……","isCorrect":false},{"order":1,"content":"B. 既……又……","isCorrect":true},{"order":2,"content":"C. 不但……也……","isCorrect":false},{"order":3,"content":"D. 一边……一边……","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk4s5q017","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 他们___说各的，谁也不听谁。","payload":{"options":[{"order":0,"content":"A. 各","isCorrect":true},{"order":1,"content":"B. 每","isCorrect":false},{"order":2,"content":"C. 他","isCorrect":false},{"order":3,"content":"D. 自","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk4s5q018","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 我___也会去看看电影，但是不常去。","payload":{"options":[{"order":0,"content":"A. 从来","isCorrect":false},{"order":1,"content":"B. 一直","isCorrect":false},{"order":2,"content":"C. 总是","isCorrect":false},{"order":3,"content":"D. 偶尔","isCorrect":true}]},"question_order":18,"points":1},
  {"id":"hsk4s5q019","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. ___你已经知道了，我就不说了。","payload":{"options":[{"order":0,"content":"A. 不管","isCorrect":false},{"order":1,"content":"B. 既然","isCorrect":true},{"order":2,"content":"C. 即使","isCorrect":false},{"order":3,"content":"D. 尽管","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk4s5q020","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 好的老师能___学生喜欢上学习。","payload":{"options":[{"order":0,"content":"A. 让得","isCorrect":false},{"order":1,"content":"B. 把","isCorrect":false},{"order":2,"content":"C. 使","isCorrect":true},{"order":3,"content":"D. 被","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk4s5q021","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 21. 你快点儿，___我们要迟到了。","payload":{"options":[{"order":0,"content":"A. 而且","isCorrect":false},{"order":1,"content":"B. 即使","isCorrect":false},{"order":2,"content":"C. 否则","isCorrect":true},{"order":3,"content":"D. 于是","isCorrect":false}]},"question_order":21,"points":1},
  {"id":"hsk4s5q022","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 22. ___多忙，他每天都给妈妈打电话。","payload":{"options":[{"order":0,"content":"A. 不管","isCorrect":true},{"order":1,"content":"B. 尽管","isCorrect":false},{"order":2,"content":"C. 既然","isCorrect":false},{"order":3,"content":"D. 虽然","isCorrect":false}]},"question_order":22,"points":1},
  {"id":"hsk4s5q023","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 23. 他___没有吃过中国菜。","payload":{"options":[{"order":0,"content":"A. 偶尔","isCorrect":false},{"order":1,"content":"B. 已经","isCorrect":false},{"order":2,"content":"C. 刚才","isCorrect":false},{"order":3,"content":"D. 从来","isCorrect":true}]},"question_order":23,"points":1},
  {"id":"hsk4s5q024","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 24. 哥哥学习很好，___弟弟却不爱学习。","payload":{"options":[{"order":0,"content":"A. 于是","isCorrect":false},{"order":1,"content":"B. 而","isCorrect":true},{"order":2,"content":"C. 所以","isCorrect":false},{"order":3,"content":"D. 因此","isCorrect":false}]},"question_order":24,"points":1},
  {"id":"hsk4s5q025","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 25. ___你不去，我也要去。","payload":{"options":[{"order":0,"content":"A. 由于","isCorrect":false},{"order":1,"content":"B. 即使","isCorrect":true},{"order":2,"content":"C. 既然","isCorrect":false},{"order":3,"content":"D. 因为","isCorrect":false}]},"question_order":25,"points":1},
  {"id":"hsk4s5q026","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 26. 我说的不是你，___他。","payload":{"options":[{"order":0,"content":"A. 就是","isCorrect":false},{"order":1,"content":"B. 还是","isCorrect":false},{"order":2,"content":"C. 而是","isCorrect":true},{"order":3,"content":"D. 但是","isCorrect":false}]},"question_order":26,"points":1},
  {"id":"hsk4s5q027","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 27. 他不___喜欢吃甜的。","payload":{"options":[{"order":0,"content":"A. 怎么","isCorrect":true},{"order":1,"content":"B. 什么","isCorrect":false},{"order":2,"content":"C. 多么","isCorrect":false},{"order":3,"content":"D. 怎样","isCorrect":false}]},"question_order":27,"points":1},
  {"id":"hsk4s5q028","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 28. ___遇到什么问题，他都不怕。","payload":{"options":[{"order":0,"content":"A. 即使","isCorrect":false},{"order":1,"content":"B. 虽然","isCorrect":false},{"order":2,"content":"C. 既然","isCorrect":false},{"order":3,"content":"D. 无论","isCorrect":true}]},"question_order":28,"points":1},
  {"id":"hsk4s5q029","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 29. 冬天来了，天气一天比一天___。","payload":{"options":[{"order":0,"content":"A. 很冷","isCorrect":false},{"order":1,"content":"B. 冷了","isCorrect":false},{"order":2,"content":"C. 太冷","isCorrect":false},{"order":3,"content":"D. 冷","isCorrect":true}]},"question_order":29,"points":1},
  {"id":"hsk4s5q030","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 30. 你___想买哪一件？","payload":{"options":[{"order":0,"content":"A. 到","isCorrect":false},{"order":1,"content":"B. 究竟","isCorrect":true},{"order":2,"content":"C. 终于","isCorrect":false},{"order":3,"content":"D. 最后","isCorrect":false}]},"question_order":30,"points":1},
  {"id":"hsk4s5q031","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 31. 这家饭馆的菜很好吃，___价格不贵，所以客人很多。","payload":{"options":[{"order":0,"content":"A. 加上","isCorrect":true},{"order":1,"content":"B. 于是","isCorrect":false},{"order":2,"content":"C. 否则","isCorrect":false},{"order":3,"content":"D. 甚至","isCorrect":false}]},"question_order":31,"points":1},
  {"id":"hsk4s5q032","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 32. 他说了很多次假话，我___也不相信他了。","payload":{"options":[{"order":0,"content":"A. 再次","isCorrect":false},{"order":1,"content":"B. 又","isCorrect":false},{"order":2,"content":"C. 再","isCorrect":true},{"order":3,"content":"D. 还","isCorrect":false}]},"question_order":32,"points":1},
  {"id":"hsk4s5q033","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 33. 骑自行车___开车快。","payload":{"options":[{"order":0,"content":"A. 不比","isCorrect":false},{"order":1,"content":"B. 没比","isCorrect":false},{"order":2,"content":"C. 不如","isCorrect":true},{"order":3,"content":"D. 比不","isCorrect":false}]},"question_order":33,"points":1},
  {"id":"hsk4s5q034","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 34. 我已经把衣服洗___。","payload":{"options":[{"order":0,"content":"A. 了","isCorrect":true},{"order":1,"content":"B. 着","isCorrect":false},{"order":2,"content":"C. 过","isCorrect":false},{"order":3,"content":"D. 的","isCorrect":false}]},"question_order":34,"points":1},
  {"id":"hsk4s5q035","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 35. 他平时很努力，这次考试___没考好。","payload":{"options":[{"order":0,"content":"A. 就","isCorrect":false},{"order":1,"content":"B. 却","isCorrect":true},{"order":2,"content":"C. 才","isCorrect":false},{"order":3,"content":"D. 都","isCorrect":false}]},"question_order":35,"points":1},
  {"id":"hsk4s5q036","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 36. 连小孩子___知道这件事。","payload":{"options":[{"order":0,"content":"A. 都","isCorrect":true},{"order":1,"content":"B. 才","isCorrect":false},{"order":2,"content":"C. 就","isCorrect":false},{"order":3,"content":"D. 还","isCorrect":false}]},"question_order":36,"points":1},
  {"id":"hsk4s5q037","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 37. 我的蛋糕___弟弟吃了。","payload":{"options":[{"order":0,"content":"A. 把","isCorrect":false},{"order":1,"content":"B. 使","isCorrect":false},{"order":2,"content":"C. 让","isCorrect":true},{"order":3,"content":"D. 给了","isCorrect":false}]},"question_order":37,"points":1},
  {"id":"hsk4s5q038","section_id":"hsk4s5s01","question_type":"SINGLE_CHOICE","prompt":"Câu 38. 明天要考试，你___不知道吗？","payload":{"options":[{"order":0,"content":"A. 到底","isCorrect":false},{"order":1,"content":"B. 难道","isCorrect":true},{"order":2,"content":"C. 究竟","isCorrect":false},{"order":3,"content":"D. 怎么样","isCorrect":false}]},"question_order":38,"points":1},
  {"id":"hsk4s5q039","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 39. Sắp xếp thành câu: 由于 / 比赛 / 天气不好 / 取消了","payload":{"orderedTokens":["由于","天气不好","比赛","取消了"]},"question_order":1,"points":1},
  {"id":"hsk4s5q040","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 40. Sắp xếp thành câu: 不仅 / 而且 / 这家店的东西 / 便宜 / 很好","payload":{"orderedTokens":["这家店的东西","不仅","便宜","而且","很好"]},"question_order":2,"points":1},
  {"id":"hsk4s5q041","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 41. Sắp xếp thành câu: 既然 / 就 / 来了 / 多住几天吧","payload":{"orderedTokens":["既然","来了","就","多住几天吧"]},"question_order":3,"points":1},
  {"id":"hsk4s5q042","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 42. Sắp xếp thành câu: 跟上个月 / 相比 / 这个月的房租 / 贵了一点儿","payload":{"orderedTokens":["跟上个月","相比","这个月的房租","贵了一点儿"]},"question_order":4,"points":1},
  {"id":"hsk4s5q043","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 43. Sắp xếp thành câu: 尽管 / 但是 / 下着大雨 / 他还是来了","payload":{"orderedTokens":["尽管","下着大雨","但是","他还是来了"]},"question_order":5,"points":1},
  {"id":"hsk4s5q044","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 44. Sắp xếp thành câu: 即使 / 也 / 再忙 / 他 / 会每天锻炼","payload":{"orderedTokens":["即使","再忙","他","也","会每天锻炼"]},"question_order":6,"points":1},
  {"id":"hsk4s5q045","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 45. Sắp xếp thành câu: 作为 / 一名学生 / 我们 / 应该尊重老师","payload":{"orderedTokens":["作为","一名学生","我们","应该尊重老师"]},"question_order":7,"points":1},
  {"id":"hsk4s5q046","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 46. Sắp xếp thành câu: 首先 / 然后 / 要了解自己 / 再选择工作","payload":{"orderedTokens":["首先","要了解自己","然后","再选择工作"]},"question_order":8,"points":1},
  {"id":"hsk4s5q047","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 47. Sắp xếp thành câu: 把 / 我 / 这篇文章 / 读了 / 两遍","payload":{"orderedTokens":["我","把","这篇文章","读了","两遍"]},"question_order":9,"points":1},
  {"id":"hsk4s5q048","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 48. Sắp xếp thành câu: 连 / 都 / 他 / 一个字 / 没写","payload":{"orderedTokens":["他","连","一个字","都","没写"]},"question_order":10,"points":1},
  {"id":"hsk4s5q049","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 49. Sắp xếp thành câu: 不是 / 就是 / 他每天 / 工作 / 学习","payload":{"orderedTokens":["他每天","不是","工作","就是","学习"]},"question_order":11,"points":1},
  {"id":"hsk4s5q050","section_id":"hsk4s5s02","question_type":"ORDERING","prompt":"Câu 50. Sắp xếp thành câu: 难道 / 你 / 不想 / 去中国留学吗","payload":{"orderedTokens":["难道","你","不想","去中国留学吗"]},"question_order":12,"points":1},
  {"id":"hsk4s5q051","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 51. 要是你有任何问题，就给我打电话。","payload":{"answerKey":"Nếu bạn có bất kỳ vấn đề gì thì cứ gọi điện cho tôi."},"question_order":1,"points":1},
  {"id":"hsk4s5q052","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 52. 他太忙了，甚至把自己的生日都忘了。","payload":{"answerKey":"Anh ấy bận quá, thậm chí quên cả sinh nhật của mình."},"question_order":2,"points":1},
  {"id":"hsk4s5q053","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 53. 拿我来说，我每个星期至少运动三次。","payload":{"answerKey":"Lấy tôi làm ví dụ, mỗi tuần tôi vận động ít nhất ba lần."},"question_order":3,"points":1},
  {"id":"hsk4s5q054","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 54. 不管遇到什么困难，我们都要想办法解决。","payload":{"answerKey":"Bất kể gặp khó khăn gì, chúng ta đều phải nghĩ cách giải quyết."},"question_order":4,"points":1},
  {"id":"hsk4s5q055","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 55. 尽管他很年轻，可是工作经验很多。","payload":{"answerKey":"Mặc dù anh ấy còn rất trẻ nhưng kinh nghiệm làm việc rất nhiều."},"question_order":5,"points":1},
  {"id":"hsk4s5q056","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 56. 即使明天下大雨，比赛也不会取消。","payload":{"answerKey":"Cho dù ngày mai mưa to, trận đấu cũng sẽ không bị hủy."},"question_order":6,"points":1},
  {"id":"hsk4s5q057","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 57. 对于这个问题，大家的看法不太一样。","payload":{"answerKey":"Đối với vấn đề này, quan điểm của mọi người không giống nhau lắm."},"question_order":7,"points":1},
  {"id":"hsk4s5q058","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 58. 跟坐火车相比，坐飞机快多了，不过也贵多了。","payload":{"answerKey":"So với đi tàu hỏa, đi máy bay nhanh hơn nhiều, nhưng cũng đắt hơn nhiều."},"question_order":8,"points":1},
  {"id":"hsk4s5q059","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 59. 互联网使我们的生活发生了很大的变化。","payload":{"answerKey":"Internet làm cho cuộc sống của chúng ta thay đổi rất lớn."},"question_order":9,"points":1},
  {"id":"hsk4s5q060","section_id":"hsk4s5s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 60. 外面堵车堵得很厉害，说不定他要晚一点儿才到。","payload":{"answerKey":"Bên ngoài tắc đường rất nghiêm trọng, không chừng anh ấy sẽ đến muộn một chút."},"question_order":10,"points":1},
  {"id":"hsk4s5q061","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 61. Tôi đã nộp đơn xin học bổng.","payload":{"answerKey":"我申请了奖学金。"},"question_order":1,"points":1},
  {"id":"hsk4s5q062","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 62. Căn nhà này đẹp thì đẹp thật, nhưng hơi xa.","payload":{"answerKey":"这个房子好看是好看，不过有点儿远。"},"question_order":2,"points":1},
  {"id":"hsk4s5q063","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 63. Nhiều món như vậy, hai chúng ta ăn không hết đâu.","payload":{"answerKey":"这么多菜，我们两个人吃不了。"},"question_order":3,"points":1},
  {"id":"hsk4s5q064","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 64. Chúng ta phải tiết kiệm nước.","payload":{"answerKey":"我们要节约用水。"},"question_order":4,"points":1},
  {"id":"hsk4s5q065","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 65. Tôi chưa bao giờ đến Thượng Hải.","payload":{"answerKey":"我从来没去过上海。"},"question_order":5,"points":1},
  {"id":"hsk4s5q066","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 66. Dù bạn có đi hay không, tôi cũng sẽ đi.","payload":{"answerKey":"不管你去不去，我都会去。"},"question_order":6,"points":1},
  {"id":"hsk4s5q067","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 67. Anh ấy không phải là giáo viên mà là bác sĩ.","payload":{"answerKey":"他不是老师，而是医生。"},"question_order":7,"points":1},
  {"id":"hsk4s5q068","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 68. Mùa đông ở đây không lạnh bằng Bắc Kinh.","payload":{"answerKey":"这里的冬天不如北京冷。"},"question_order":8,"points":1},
  {"id":"hsk4s5q069","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 69. Cô giáo khen anh ấy viết chữ đẹp.","payload":{"answerKey":"老师表扬他字写得很好看。"},"question_order":9,"points":1},
  {"id":"hsk4s5q070","section_id":"hsk4s5s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 70. Chẳng lẽ bạn quên rồi sao?","payload":{"answerKey":"难道你忘了吗？"},"question_order":10,"points":1},
  {"id":"hsk4s5q071","section_id":"hsk4s5s05","question_type":"TRUE_FALSE","prompt":"Câu 71. 安妮是拿奖学金来中国学习的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk4s5q072","section_id":"hsk4s5s05","question_type":"TRUE_FALSE","prompt":"Câu 72. 安妮刚来的时候汉语说得很好。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk4s5q073","section_id":"hsk4s5s05","question_type":"TRUE_FALSE","prompt":"Câu 73. 安妮的中国同学对她很热情。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk4s5q074","section_id":"hsk4s5s05","question_type":"SINGLE_CHOICE","prompt":"Câu 74. 安妮刚来的时候为什么常常感冒？","payload":{"options":[{"order":0,"content":"A. 不习惯这里的天气","isCorrect":true},{"order":1,"content":"B. 工作太累","isCorrect":false},{"order":2,"content":"C. 不喜欢吃中国菜","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s5q075","section_id":"hsk4s5s05","question_type":"SINGLE_CHOICE","prompt":"Câu 75. 现在安妮做什么工作？","payload":{"options":[{"order":0,"content":"A. 老师","isCorrect":false},{"order":1,"content":"B. 翻译","isCorrect":true},{"order":2,"content":"C. 医生","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk4s5q076","section_id":"hsk4s5s05","question_type":"SINGLE_CHOICE","prompt":"Câu 76. 安妮觉得学汉语怎么样？","payload":{"options":[{"order":0,"content":"A. 很容易","isCorrect":false},{"order":1,"content":"B. 没有意思","isCorrect":false},{"order":2,"content":"C. 很辛苦，但是来中国是对的","isCorrect":true}]},"question_order":6,"points":1},
  {"id":"hsk4s5q077","section_id":"hsk4s5s05","question_type":"TRUE_FALSE","prompt":"Câu 77. 现在在网上就能买东西。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk4s5q078","section_id":"hsk4s5s05","question_type":"TRUE_FALSE","prompt":"Câu 78. 用手机支付很麻烦。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":8,"points":1},
  {"id":"hsk4s5q079","section_id":"hsk4s5s05","question_type":"TRUE_FALSE","prompt":"Câu 79. 上网时间太长对身体不好。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk4s5q080","section_id":"hsk4s5s05","question_type":"SINGLE_CHOICE","prompt":"Câu 80. 根据这段话，有的人在网上会怎么样？","payload":{"options":[{"order":0,"content":"A. 买很多不需要的东西","isCorrect":true},{"order":1,"content":"B. 找到好工作","isCorrect":false},{"order":2,"content":"C. 认识很多朋友","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk4s5q081","section_id":"hsk4s5s05","question_type":"SINGLE_CHOICE","prompt":"Câu 81. 这段话主要说的是什么？","payload":{"options":[{"order":0,"content":"A. 怎么在网上买东西","isCorrect":false},{"order":1,"content":"B. 互联网的好处和问题","isCorrect":true},{"order":2,"content":"C. 怎么节约钱","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk4s5q082","section_id":"hsk4s5s05","question_type":"SINGLE_CHOICE","prompt":"Câu 82. 作者认为我们应该怎么做？","payload":{"options":[{"order":0,"content":"A. 既要用好互联网，又不要用得太多","isCorrect":true},{"order":1,"content":"B. 不要上网","isCorrect":false},{"order":2,"content":"C. 每天多上网","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk4s5q083","section_id":"hsk4s5s06","question_type":"PINYIN_FILL","prompt":"Câu 83. Tā ná dào le jiǎng ( xué ) jīn.\n他拿到了奖（..........）金。","payload":{"answerKey":"学","pinyinHint":"xué"},"question_order":1,"points":1},
  {"id":"hsk4s5q084","section_id":"hsk4s5s06","question_type":"PINYIN_FILL","prompt":"Câu 84. Zhèlǐ de fáng ( zū ) hěn guì.\n这里的房（..........）很贵。","payload":{"answerKey":"租","pinyinHint":"zū"},"question_order":2,"points":1},
  {"id":"hsk4s5q085","section_id":"hsk4s5s06","question_type":"PINYIN_FILL","prompt":"Câu 85. Tā késou de hěn lì ( hài ).\n他咳嗽得很厉（..........）。","payload":{"answerKey":"害","pinyinHint":"hài"},"question_order":3,"points":1},
  {"id":"hsk4s5q086","section_id":"hsk4s5s06","question_type":"PINYIN_FILL","prompt":"Câu 86. Wǒmen yào jié ( yuē ) yòng shuǐ.\n我们要节（..........）用水。","payload":{"answerKey":"约","pinyinHint":"yuē"},"question_order":4,"points":1},
  {"id":"hsk4s5q087","section_id":"hsk4s5s06","question_type":"PINYIN_FILL","prompt":"Câu 87. Wàimiàn lěng, chuān shang wài ( tào ) ba.\n外面冷，穿上外（..........）吧。","payload":{"answerKey":"套","pinyinHint":"tào"},"question_order":5,"points":1},
  {"id":"hsk4s5q088","section_id":"hsk4s5s06","question_type":"PINYIN_FILL","prompt":"Câu 88. Hángbān qǔ ( xiāo ) le.\n航班取（..........）了。","payload":{"answerKey":"消","pinyinHint":"xiāo"},"question_order":6,"points":1},
  {"id":"hsk4s5q089","section_id":"hsk4s5s06","question_type":"PINYIN_FILL","prompt":"Câu 89. Tā de Hànyǔ hěn liú ( lì ).\n他的汉语很流（..........）。","payload":{"answerKey":"利","pinyinHint":"lì"},"question_order":7,"points":1},
  {"id":"hsk4s5q090","section_id":"hsk4s5s07","question_type":"ESSAY","prompt":"Câu 90. Viết một đoạn văn khoảng 120–150 chữ Hán với chủ đề “Hành trình học tiếng Trung của tôi”.\nGợi ý dùng (ít nhất 4 cấu trúc): 随着、不仅……而且……、尽管……但是……、即使……也……、连……都……、一天比一天","payload":{"rubric":"Viết đoạn văn khoảng 120–150 chữ Hán về hành trình học tiếng Trung, dùng ít nhất bốn cấu trúc được gợi ý.\n\nBài viết mẫu trong tài liệu (tham khảo): 三年前，我开始学习汉语。刚开始的时候，我连拼音都读不好，觉得汉语太难了。不过，我的老师常常鼓励我，她不仅教我说汉语，而且给我介绍了很多中国文化。随着时间的过去，我的汉语一天比一天好。现在我已经能用汉语跟中国朋友聊天了。尽管学汉语很辛苦，但是我觉得非常有意思。我打算明年申请去中国留学，即使会遇到很多困难，我也会努力的。我相信，只要努力，就一定能学好汉语。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk4comprehensiveassessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 4 tổng hợp seed did not create all 7 sections';
  END IF;

  IF (SELECT COUNT(*) FROM "CourseAssessmentQuestion" question JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId" WHERE section."assessmentId" = 'hsk4comprehensiveassessment20261218') <> 90 THEN
    RAISE EXCEPTION 'HSK 4 tổng hợp seed did not create all 90 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id FROM (VALUES
      ('hsk4s5s01', 38),
      ('hsk4s5s02', 12),
      ('hsk4s5s03', 10),
      ('hsk4s5s04', 10),
      ('hsk4s5s05', 12),
      ('hsk4s5s06', 7),
      ('hsk4s5s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (SELECT "sectionId", COUNT(*)::INTEGER AS question_count FROM "CourseAssessmentQuestion" GROUP BY "sectionId") actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 4 tổng hợp seed has an unexpected question distribution';
  END IF;
END
$verify$;
