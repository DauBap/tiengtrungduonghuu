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
    WHERE "id" = 'hsk4stage3assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 4 – Chặng 3 (Bài 11–15)')
  ) THEN
    RAISE EXCEPTION 'HSK 4 Chặng 3 assessment already exists; refusing to duplicate it';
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
    'hsk4stage3assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 4 – Chặng 3 (Bài 11–15)',
    $description$50 câu · 60 phút. Phạm vi: Bài 11–15 Giáo trình New HSK 4B (新HSK教程4B), kèm kiến thức Bài 1–10 và từ vựng HSK 1–3.

Ngữ pháp: 即使……也……, 就是……也……, 不是……而是……, 就是说, 不怎么, câu phủ định kép, 无论……都/也……, 为了……而……, 怎么都/也+不/没……, 一+lượng từ+比+一+lượng từ, 大约/左右, 作为, 究竟, 首先……然后/其次……, 加上, 对于, 再也不/没……, 由, 把+V(一/了)V, A不如B.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk4s3s01', 'hsk4stage3assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk4s3s02', 'hsk4stage3assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk4s3s03', 'hsk4stage3assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk4s3s04', 'hsk4stage3assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk4s3s05', 'hsk4stage3assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$小林今年大学毕业，一直在找工作。上个月，他申请了一家大公司的工作。这家公司首先要笔试，然后要面试。为了通过笔试，他每天晚上都看书看到十二点。笔试的时候，题目很难，加上时间很紧张，他怎么也做不完。他本来以为没有希望了，没想到一个星期以后，公司让他去面试。面试的时候，经理问了他很多问题，小林都回答得很好。最后，经理对他说：“即使你没有工作经验，我们也愿意给你一个机会。”现在小林已经开始上班了，同学们都很羡慕他。$stimulus$, 5),
  ('hsk4s3s06', 'hsk4stage3assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk4s3s07', 'hsk4stage3assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk4s3q001","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “羡慕” là:","payload":{"options":[{"order":0,"content":"A. xiānmù","isCorrect":false},{"order":1,"content":"B. xiànmū","isCorrect":false},{"order":2,"content":"C. xiànmù","isCorrect":true},{"order":3,"content":"D. xiǎnmù","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk4s3q002","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. 他的___不太好，常常生气。","payload":{"options":[{"order":0,"content":"A. 脾气","isCorrect":true},{"order":1,"content":"B. 力气","isCorrect":false},{"order":2,"content":"C. 空气","isCorrect":false},{"order":3,"content":"D. 天气","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk4s3q003","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “giảm giá”?","payload":{"options":[{"order":0,"content":"A. 价格","isCorrect":false},{"order":1,"content":"B. 打算","isCorrect":false},{"order":2,"content":"C. 便宜","isCorrect":false},{"order":3,"content":"D. 打折","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk4s3q004","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “áo khoác”?","payload":{"options":[{"order":0,"content":"A. 衬衫","isCorrect":false},{"order":1,"content":"B. 外套","isCorrect":true},{"order":2,"content":"C. 裙子","isCorrect":false},{"order":3,"content":"D. 裤子","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s3q005","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. ___明天下雨，我们也要去。","payload":{"options":[{"order":0,"content":"A. 即使","isCorrect":true},{"order":1,"content":"B. 要是","isCorrect":false},{"order":2,"content":"C. 因为","isCorrect":false},{"order":3,"content":"D. 既然","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk4s3q006","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 他不是不想来，___太忙了。","payload":{"options":[{"order":0,"content":"A. 就是","isCorrect":false},{"order":1,"content":"B. 但是","isCorrect":false},{"order":2,"content":"C. 而是","isCorrect":true},{"order":3,"content":"D. 还是","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk4s3q007","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 我不___喜欢吃辣的。","payload":{"options":[{"order":0,"content":"A. 怎样","isCorrect":false},{"order":1,"content":"B. 怎么","isCorrect":true},{"order":2,"content":"C. 什么","isCorrect":false},{"order":3,"content":"D. 多么","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk4s3q008","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. ___你去不去，我都要去。","payload":{"options":[{"order":0,"content":"A. 即使","isCorrect":false},{"order":1,"content":"B. 尽管","isCorrect":false},{"order":2,"content":"C. 既然","isCorrect":false},{"order":3,"content":"D. 无论","isCorrect":true}]},"question_order":8,"points":1},
  {"id":"hsk4s3q009","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 他为了学好汉语___来到中国。","payload":{"options":[{"order":0,"content":"A. 才","isCorrect":false},{"order":1,"content":"B. 就","isCorrect":false},{"order":2,"content":"C. 并","isCorrect":false},{"order":3,"content":"D. 而","isCorrect":true}]},"question_order":9,"points":1},
  {"id":"hsk4s3q010","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 这个字我怎么写___写不好。","payload":{"options":[{"order":0,"content":"A. 就","isCorrect":false},{"order":1,"content":"B. 也","isCorrect":true},{"order":2,"content":"C. 才","isCorrect":false},{"order":3,"content":"D. 还","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk4s3q011","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 天气一天___一天冷。","payload":{"options":[{"order":0,"content":"A. 越","isCorrect":false},{"order":1,"content":"B. 更","isCorrect":false},{"order":2,"content":"C. 比","isCorrect":true},{"order":3,"content":"D. 很","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk4s3q012","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 从这儿到学校___要二十分钟。","payload":{"options":[{"order":0,"content":"A. 大约","isCorrect":true},{"order":1,"content":"B. 左右","isCorrect":false},{"order":2,"content":"C. 多少","isCorrect":false},{"order":3,"content":"D. 一些","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk4s3q013","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. ___一名老师，我应该关心每一个学生。","payload":{"options":[{"order":0,"content":"A. 当然","isCorrect":false},{"order":1,"content":"B. 作为","isCorrect":true},{"order":2,"content":"C. 成为","isCorrect":false},{"order":3,"content":"D. 认为","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk4s3q014","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 你___想去哪儿？快说吧。","payload":{"options":[{"order":0,"content":"A. 到","isCorrect":false},{"order":1,"content":"B. 底","isCorrect":false},{"order":2,"content":"C. 究","isCorrect":false},{"order":3,"content":"D. 究竟","isCorrect":true}]},"question_order":14,"points":1},
  {"id":"hsk4s3q015","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 学汉语，___要多听，然后要多说。","payload":{"options":[{"order":0,"content":"A. 以前","isCorrect":false},{"order":1,"content":"B. 第一","isCorrect":false},{"order":2,"content":"C. 首先","isCorrect":true},{"order":3,"content":"D. 开始","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk4s3q016","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 今天很冷，___我没穿外套，所以感冒了。","payload":{"options":[{"order":0,"content":"A. 加上","isCorrect":true},{"order":1,"content":"B. 于是","isCorrect":false},{"order":2,"content":"C. 否则","isCorrect":false},{"order":3,"content":"D. 尽管","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk4s3q017","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. ___这个问题，大家有不同的看法。","payload":{"options":[{"order":0,"content":"A. 为了","isCorrect":false},{"order":1,"content":"B. 关","isCorrect":false},{"order":2,"content":"C. 对于","isCorrect":true},{"order":3,"content":"D. 关于是","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk4s3q018","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 那家饭馆的菜太难吃了，我___不去了。","payload":{"options":[{"order":0,"content":"A. 再也","isCorrect":true},{"order":1,"content":"B. 再次","isCorrect":false},{"order":2,"content":"C. 又也","isCorrect":false},{"order":3,"content":"D. 还也","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk4s3q019","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 这件事___我来负责。","payload":{"options":[{"order":0,"content":"A. 被","isCorrect":false},{"order":1,"content":"B. 给","isCorrect":false},{"order":2,"content":"C. 把","isCorrect":false},{"order":3,"content":"D. 由","isCorrect":true}]},"question_order":19,"points":1},
  {"id":"hsk4s3q020","section_id":"hsk4s3s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 坐火车___坐飞机快。","payload":{"options":[{"order":0,"content":"A. 不比","isCorrect":false},{"order":1,"content":"B. 不如","isCorrect":true},{"order":2,"content":"C. 没比","isCorrect":false},{"order":3,"content":"D. 比不","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk4s3q021","section_id":"hsk4s3s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 即使 / 也 / 明天下雨 / 我们 / 要去","payload":{"orderedTokens":["即使","明天下雨","我们","也","要去"]},"question_order":1,"points":1},
  {"id":"hsk4s3q022","section_id":"hsk4s3s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 不是 / 而是 / 他 / 我的哥哥 / 我的朋友","payload":{"orderedTokens":["他","不是","我的哥哥","而是","我的朋友"]},"question_order":2,"points":1},
  {"id":"hsk4s3q023","section_id":"hsk4s3s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 没有人 / 不 / 他 / 喜欢","payload":{"orderedTokens":["没有人","不","喜欢","他"]},"question_order":3,"points":1},
  {"id":"hsk4s3q024","section_id":"hsk4s3s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 无论 / 都 / 多晚 / 妈妈 / 会等我回家","payload":{"orderedTokens":["无论","多晚","妈妈","都","会等我回家"]},"question_order":4,"points":1},
  {"id":"hsk4s3q025","section_id":"hsk4s3s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 一天 / 比 / 一天 / 他的汉语 / 好","payload":{"orderedTokens":["他的汉语","一天","比","一天","好"]},"question_order":5,"points":1},
  {"id":"hsk4s3q026","section_id":"hsk4s3s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 大约 / 这件外套 / 三百块钱","payload":{"orderedTokens":["这件外套","大约","三百块钱"]},"question_order":6,"points":1},
  {"id":"hsk4s3q027","section_id":"hsk4s3s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 首先 / 然后 / 我们 / 去超市 / 去吃饭","payload":{"orderedTokens":["我们","首先","去超市","然后","去吃饭"]},"question_order":7,"points":1},
  {"id":"hsk4s3q028","section_id":"hsk4s3s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 不如 / 坐公共汽车 / 坐地铁 / 方便","payload":{"orderedTokens":["坐地铁","不如","坐公共汽车","方便"]},"question_order":8,"points":1},
  {"id":"hsk4s3q029","section_id":"hsk4s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 他不怎么喜欢运动，就是说，他很少锻炼身体。","payload":{"answerKey":"Anh ấy không thích vận động lắm, nghĩa là anh ấy rất ít rèn luyện thân thể."},"question_order":1,"points":1},
  {"id":"hsk4s3q030","section_id":"hsk4s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 为了通过面试，他准备了很长时间。","payload":{"answerKey":"Để vượt qua vòng phỏng vấn, anh ấy đã chuẩn bị rất lâu."},"question_order":2,"points":1},
  {"id":"hsk4s3q031","section_id":"hsk4s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 中秋节的时候，中国人有吃月饼的习惯。","payload":{"answerKey":"Vào dịp Tết Trung thu, người Trung Quốc có thói quen ăn bánh trung thu."},"question_order":3,"points":1},
  {"id":"hsk4s3q032","section_id":"hsk4s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 对于这件事，你究竟是怎么想的？","payload":{"answerKey":"Đối với chuyện này, rốt cuộc bạn nghĩ thế nào?"},"question_order":4,"points":1},
  {"id":"hsk4s3q033","section_id":"hsk4s3s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 这家商店的衣服正在打折，加上样子也好看，所以买的人很多。","payload":{"answerKey":"Quần áo ở cửa hàng này đang giảm giá, thêm vào đó kiểu dáng cũng đẹp, nên rất nhiều người mua."},"question_order":5,"points":1},
  {"id":"hsk4s3q034","section_id":"hsk4s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Cho dù bận đến mấy, tôi cũng sẽ đến.","payload":{"answerKey":"即使再忙，我也会来。","acceptedAnswers":["就是再忙，我也会来。"]},"question_order":1,"points":1},
  {"id":"hsk4s3q035","section_id":"hsk4s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Tôi rất ngưỡng mộ bạn.","payload":{"answerKey":"我很羡慕你。"},"question_order":2,"points":1},
  {"id":"hsk4s3q036","section_id":"hsk4s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Tôi sẽ không bao giờ quên ngày hôm đó nữa.","payload":{"answerKey":"我再也不会忘记那一天。"},"question_order":3,"points":1},
  {"id":"hsk4s3q037","section_id":"hsk4s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Chiếc áo này không đẹp bằng chiếc kia.","payload":{"answerKey":"这件衣服不如那件好看。"},"question_order":4,"points":1},
  {"id":"hsk4s3q038","section_id":"hsk4s3s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Là học sinh, chúng ta nên học tập chăm chỉ.","payload":{"answerKey":"作为学生，我们应该努力学习。"},"question_order":5,"points":1},
  {"id":"hsk4s3q039","section_id":"hsk4s3s05","question_type":"TRUE_FALSE","prompt":"Câu 39. 这家公司首先要面试。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk4s3q040","section_id":"hsk4s3s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 为了通过笔试，小林每天晚上都看书看到十二点。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk4s3q041","section_id":"hsk4s3s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 笔试的题目小林都做完了。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk4s3q042","section_id":"hsk4s3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 笔试的时候怎么样？","payload":{"options":[{"order":0,"content":"A. 题目很容易","isCorrect":false},{"order":1,"content":"B. 题目很难，时间也紧张","isCorrect":true},{"order":2,"content":"C. 小林很早就做完了","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s3q043","section_id":"hsk4s3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 面试的时候，小林怎么样？","payload":{"options":[{"order":0,"content":"A. 问题都回答得很好","isCorrect":true},{"order":1,"content":"B. 一个问题也没回答","isCorrect":false},{"order":2,"content":"C. 很紧张，说不出话","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk4s3q044","section_id":"hsk4s3s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 现在同学们觉得怎么样？","payload":{"options":[{"order":0,"content":"A. 很生气","isCorrect":false},{"order":1,"content":"B. 很羡慕小林","isCorrect":true},{"order":2,"content":"C. 很担心小林","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk4s3q045","section_id":"hsk4s3s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Wǒ hěn ( xiàn ) mù nǐ.\n我很（..........）慕你。","payload":{"answerKey":"羡","pinyinHint":"xiàn"},"question_order":1,"points":1},
  {"id":"hsk4s3q046","section_id":"hsk4s3s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Tā de ( pí ) qi hěn hǎo.\n他的（..........）气很好。","payload":{"answerKey":"脾","pinyinHint":"pí"},"question_order":2,"points":1},
  {"id":"hsk4s3q047","section_id":"hsk4s3s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Zhè jiàn yīfu dǎ ( zhé ) le.\n这件衣服打（..........）了。","payload":{"answerKey":"折","pinyinHint":"zhé"},"question_order":3,"points":1},
  {"id":"hsk4s3q048","section_id":"hsk4s3s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Wàimiàn hěn lěng, chuān shang wài ( tào ) ba.\n外面很冷，穿上外（..........）吧。","payload":{"answerKey":"套","pinyinHint":"tào"},"question_order":4,"points":1},
  {"id":"hsk4s3q049","section_id":"hsk4s3s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Míngtiān wǒ yào qù miàn ( shì ).\n明天我要去面（..........）。","payload":{"answerKey":"试","pinyinHint":"shì"},"question_order":5,"points":1},
  {"id":"hsk4s3q050","section_id":"hsk4s3s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 80–120 chữ Hán kể về một lần đi mua sắm hoặc một lần đi thi/phỏng vấn của bạn.\nGợi ý dùng: 即使……也……、无论……都……、为了……、首先……然后……、不如","payload":{"rubric":"Viết đoạn văn khoảng 80–120 chữ Hán kể về một lần đi mua sắm hoặc một lần đi thi/phỏng vấn. Khuyến khích dùng 即使……也……、无论……都……、为了……、首先……然后……、不如.\n\nBài viết mẫu trong tài liệu (tham khảo): 上个周末，商店里的衣服都在打折，我和妈妈一起去买东西。为了买到便宜又好看的衣服，我们早上九点就出门了。我们首先去看外套，然后又去看鞋。商店里的人非常多，大约有几百个人。我看上了一件红色的外套，可是妈妈觉得那件不如蓝色的好看，最后我们买了蓝色的。虽然有点儿累，但是我很开心。我觉得，无论买什么，都要买自己喜欢的。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk4stage3assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 4 Chặng 3 seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk4stage3assessment20261218'
  ) <> 50 THEN
    RAISE EXCEPTION 'HSK 4 Chặng 3 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk4s3s01', 20),
      ('hsk4s3s02', 8),
      ('hsk4s3s03', 5),
      ('hsk4s3s04', 5),
      ('hsk4s3s05', 6),
      ('hsk4s3s06', 5),
      ('hsk4s3s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 4 Chặng 3 seed has an unexpected question distribution';
  END IF;
END
$verify$;
