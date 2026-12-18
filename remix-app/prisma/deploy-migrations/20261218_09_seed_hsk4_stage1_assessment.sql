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
    WHERE "id" = 'hsk4stage1assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 4 – Chặng 1 (Bài 1–5)')
  ) THEN
    RAISE EXCEPTION 'HSK 4 Chặng 1 assessment already exists; refusing to duplicate it';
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
    'hsk4stage1assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 4 – Chặng 1 (Bài 1–5)',
    $description$50 câu · 60 phút. Phạm vi: Bài 1–5 Giáo trình New HSK 4上 (新HSK教程4上) và từ vựng HSK 1–3.

Ngữ pháp: 任何, 要是……就……, 随着, 一方面……另一方面……, ×就是了, ……，不过……, 并, 由于, ……×是×，就是/不过……, 不仅/不光……还/而且……, 甚至, ……，于是……, bổ ngữ khả năng “V得/不了”, 再说, 既……又/也……, 来得及/来不及, 至少, 够, 各×各的, 等.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk4s1s01', 'hsk4stage1assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk4s1s02', 'hsk4stage1assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk4s1s03', 'hsk4stage1assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk4s1s04', 'hsk4stage1assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk4s1s05', 'hsk4stage1assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$去年九月，我的申请通过了，还拿到了奖学金，来北京读硕士。刚来的时候，我对这里的生活很不适应：食堂的菜有点儿咸，我也不太会用手机支付。由于学校里没有房间了，我在学校附近租了一个房子。房子不大，不过很干净，房租也不贵。房东是一位很热情的阿姨，她不仅教我怎么扫码付钱，而且常常请我去她家吃饭。随着时间的过去，我慢慢适应了这里的生活。现在我觉得，来中国留学是我做得最对的一件事。$stimulus$, 5),
  ('hsk4s1s06', 'hsk4stage1assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk4s1s07', 'hsk4stage1assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk4s1q001","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “奖学金” là:","payload":{"options":[{"order":0,"content":"A. jiángxuéjīn","isCorrect":false},{"order":1,"content":"B. jiǎngxuéjīn","isCorrect":true},{"order":2,"content":"C. jiǎngxuéjìn","isCorrect":false},{"order":3,"content":"D. jiāngxuéjīn","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk4s1q002","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. 大家___吃各的，不用等我。","payload":{"options":[{"order":0,"content":"A. 他","isCorrect":false},{"order":1,"content":"B. 每","isCorrect":false},{"order":2,"content":"C. 各","isCorrect":true},{"order":3,"content":"D. 自","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk4s1q003","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “tiền thuê nhà”?","payload":{"options":[{"order":0,"content":"A. 房租","isCorrect":true},{"order":1,"content":"B. 房东","isCorrect":false},{"order":2,"content":"C. 工资","isCorrect":false},{"order":3,"content":"D. 价格","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk4s1q004","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “quét mã”?","payload":{"options":[{"order":0,"content":"A. 支付","isCorrect":false},{"order":1,"content":"B. 网购","isCorrect":false},{"order":2,"content":"C. 快递","isCorrect":false},{"order":3,"content":"D. 扫码","isCorrect":true}]},"question_order":4,"points":1},
  {"id":"hsk4s1q005","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. 从这儿到机场___要一个小时。","payload":{"options":[{"order":0,"content":"A. 只少","isCorrect":false},{"order":1,"content":"B. 甚至","isCorrect":false},{"order":2,"content":"C. 至少","isCorrect":true},{"order":3,"content":"D. 不够","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk4s1q006","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 我们不能把密码告诉___人。","payload":{"options":[{"order":0,"content":"A. 任何","isCorrect":true},{"order":1,"content":"B. 什么","isCorrect":false},{"order":2,"content":"C. 哪","isCorrect":false},{"order":3,"content":"D. 每","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk4s1q007","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. ___明天下雨，我们就不去了。","payload":{"options":[{"order":0,"content":"A. 由于","isCorrect":false},{"order":1,"content":"B. 随着","isCorrect":false},{"order":2,"content":"C. 于是","isCorrect":false},{"order":3,"content":"D. 要是","isCorrect":true}]},"question_order":7,"points":1},
  {"id":"hsk4s1q008","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. ___经济的发展，人们的生活越来越好。","payload":{"options":[{"order":0,"content":"A. 由于","isCorrect":false},{"order":1,"content":"B. 随着","isCorrect":true},{"order":2,"content":"C. 不过","isCorrect":false},{"order":3,"content":"D. 于是","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk4s1q009","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 一方面我想去中国留学，___我又担心经济压力太大。","payload":{"options":[{"order":0,"content":"A. 另一方面","isCorrect":true},{"order":1,"content":"B. 一方面","isCorrect":false},{"order":2,"content":"C. 另外","isCorrect":false},{"order":3,"content":"D. 而且","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk4s1q010","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 你不想去，不去___了，别生气。","payload":{"options":[{"order":0,"content":"A. 也是","isCorrect":false},{"order":1,"content":"B. 才是","isCorrect":false},{"order":2,"content":"C. 就是","isCorrect":true},{"order":3,"content":"D. 还是","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk4s1q011","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 这个房子挺好的，___房租有点儿贵。","payload":{"options":[{"order":0,"content":"A. 所以","isCorrect":false},{"order":1,"content":"B. 因为","isCorrect":false},{"order":2,"content":"C. 于是","isCorrect":false},{"order":3,"content":"D. 不过","isCorrect":true}]},"question_order":11,"points":1},
  {"id":"hsk4s1q012","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 他___没有生气，只是有点儿累。","payload":{"options":[{"order":0,"content":"A. 还","isCorrect":false},{"order":1,"content":"B. 并","isCorrect":true},{"order":2,"content":"C. 再","isCorrect":false},{"order":3,"content":"D. 又","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk4s1q013","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. ___天气不好，飞机晚点了。","payload":{"options":[{"order":0,"content":"A. 随着","isCorrect":false},{"order":1,"content":"B. 要是","isCorrect":false},{"order":2,"content":"C. 由于","isCorrect":true},{"order":3,"content":"D. 不过","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk4s1q014","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 这件衣服好看是好看，___太贵了。","payload":{"options":[{"order":0,"content":"A. 就是","isCorrect":true},{"order":1,"content":"B. 而且","isCorrect":false},{"order":2,"content":"C. 于是","isCorrect":false},{"order":3,"content":"D. 甚至","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk4s1q015","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 这家店不仅东西便宜，___服务也很好。","payload":{"options":[{"order":0,"content":"A. 但是","isCorrect":false},{"order":1,"content":"B. 于是","isCorrect":false},{"order":2,"content":"C. 不过","isCorrect":false},{"order":3,"content":"D. 而且","isCorrect":true}]},"question_order":15,"points":1},
  {"id":"hsk4s1q016","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 他太忙了，___连饭都忘了吃。","payload":{"options":[{"order":0,"content":"A. 于是","isCorrect":false},{"order":1,"content":"B. 甚至","isCorrect":true},{"order":2,"content":"C. 不过","isCorrect":false},{"order":3,"content":"D. 并","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk4s1q017","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 我找不到路，___给他打了个电话。","payload":{"options":[{"order":0,"content":"A. 于是","isCorrect":true},{"order":1,"content":"B. 甚至","isCorrect":false},{"order":2,"content":"C. 不仅","isCorrect":false},{"order":3,"content":"D. 并","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk4s1q018","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 这么多菜，我们两个人吃得___吗？","payload":{"options":[{"order":0,"content":"A. 到","isCorrect":false},{"order":1,"content":"B. 好","isCorrect":false},{"order":2,"content":"C. 了","isCorrect":false},{"order":3,"content":"D. 完了","isCorrect":true}]},"question_order":18,"points":1},
  {"id":"hsk4s1q019","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 太晚了，别去了，___你明天还要上班。","payload":{"options":[{"order":0,"content":"A. 而且","isCorrect":false},{"order":1,"content":"B. 于是","isCorrect":false},{"order":2,"content":"C. 不过","isCorrect":false},{"order":3,"content":"D. 再说","isCorrect":true}]},"question_order":19,"points":1},
  {"id":"hsk4s1q020","section_id":"hsk4s1s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 你别着急，现在去还___。","payload":{"options":[{"order":0,"content":"A. 来不及","isCorrect":false},{"order":1,"content":"B. 来得及","isCorrect":true},{"order":2,"content":"C. 不及","isCorrect":false},{"order":3,"content":"D. 得及","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk4s1q021","section_id":"hsk4s1s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 任何 / 我 / 没有 / 问题","payload":{"orderedTokens":["我","没有","任何","问题"]},"question_order":1,"points":1},
  {"id":"hsk4s1q022","section_id":"hsk4s1s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 要是 / 就 / 你 / 不舒服 / 早点儿休息","payload":{"orderedTokens":["要是","你","不舒服","就","早点儿休息"]},"question_order":2,"points":1},
  {"id":"hsk4s1q023","section_id":"hsk4s1s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 随着 / 越来越 / 生活水平的提高 / 人们 / 重视健康","payload":{"orderedTokens":["随着","生活水平的提高","人们","越来越","重视健康"]},"question_order":3,"points":1},
  {"id":"hsk4s1q024","section_id":"hsk4s1s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 不过 / 这个房子 / 很大 / 离公司有点儿远","payload":{"orderedTokens":["这个房子","很大","不过","离公司有点儿远"]},"question_order":4,"points":1},
  {"id":"hsk4s1q025","section_id":"hsk4s1s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 这家店 / 不仅 / 东西多 / 而且 / 价格便宜","payload":{"orderedTokens":["这家店","不仅","东西多","而且","价格便宜"]},"question_order":5,"points":1},
  {"id":"hsk4s1q026","section_id":"hsk4s1s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 吃不了 / 这么多菜 / 我们 / 恐怕","payload":{"orderedTokens":["恐怕","我们","吃不了","这么多菜"]},"question_order":6,"points":1},
  {"id":"hsk4s1q027","section_id":"hsk4s1s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 这个小区 / 既 / 又 / 安静 / 方便","payload":{"orderedTokens":["这个小区","既","安静","又","方便"]},"question_order":7,"points":1},
  {"id":"hsk4s1q028","section_id":"hsk4s1s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 至少 / 我们 / 要 / 等 / 半个小时","payload":{"orderedTokens":["我们","至少","要","等","半个小时"]},"question_order":8,"points":1},
  {"id":"hsk4s1q029","section_id":"hsk4s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 随着经济的发展，越来越多的学生申请出国留学。","payload":{"answerKey":"Cùng với sự phát triển của kinh tế, ngày càng nhiều học sinh nộp đơn du học nước ngoài."},"question_order":1,"points":1},
  {"id":"hsk4s1q030","section_id":"hsk4s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 这个房子价格不贵，就是离地铁站有点儿远。","payload":{"answerKey":"Căn nhà này giá không đắt, chỉ có điều hơi xa ga tàu điện ngầm."},"question_order":2,"points":1},
  {"id":"hsk4s1q031","section_id":"hsk4s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 现在网购很方便，甚至用手机扫一下码就能支付。","payload":{"answerKey":"Bây giờ mua sắm trực tuyến rất tiện, thậm chí chỉ cần quét mã bằng điện thoại là thanh toán được."},"question_order":3,"points":1},
  {"id":"hsk4s1q032","section_id":"hsk4s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 大家都来了，再说时间也不早了，我们开始吧。","payload":{"answerKey":"Mọi người đến đủ rồi, hơn nữa cũng không còn sớm nữa, chúng ta bắt đầu thôi."},"question_order":4,"points":1},
  {"id":"hsk4s1q033","section_id":"hsk4s1s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 按照中国人的习惯，吃饭时要让客人先坐。","payload":{"answerKey":"Theo thói quen của người Trung Quốc, khi ăn cơm phải mời khách ngồi trước."},"question_order":5,"points":1},
  {"id":"hsk4s1q034","section_id":"hsk4s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Nếu bạn có bất kỳ vấn đề gì, cứ liên hệ với tôi.","payload":{"answerKey":"要是你有任何问题，就跟我联系。"},"question_order":1,"points":1},
  {"id":"hsk4s1q035","section_id":"hsk4s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Căn nhà này rộng thì rộng thật, nhưng tiền thuê hơi đắt.","payload":{"answerKey":"这个房子大是大，不过房租有点儿贵。","acceptedAnswers":["这个房子大是大，就是房租有点儿贵。"]},"question_order":2,"points":1},
  {"id":"hsk4s1q036","section_id":"hsk4s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Anh ấy không những biết nấu ăn, mà còn nấu rất ngon.","payload":{"answerKey":"他不仅会做饭，而且做得很好吃。"},"question_order":3,"points":1},
  {"id":"hsk4s1q037","section_id":"hsk4s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Bây giờ đi vẫn còn kịp.","payload":{"answerKey":"现在去还来得及。"},"question_order":4,"points":1},
  {"id":"hsk4s1q038","section_id":"hsk4s1s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Mỗi tuần tôi ít nhất phải đi siêu thị một lần.","payload":{"answerKey":"我每个星期至少要去一次超市。"},"question_order":5,"points":1},
  {"id":"hsk4s1q039","section_id":"hsk4s1s05","question_type":"TRUE_FALSE","prompt":"Câu 39. “我”是来北京读本科的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk4s1q040","section_id":"hsk4s1s05","question_type":"TRUE_FALSE","prompt":"Câu 40. “我”刚来的时候觉得食堂的菜有点儿咸。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk4s1q041","section_id":"hsk4s1s05","question_type":"TRUE_FALSE","prompt":"Câu 41. “我”住在学校里。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk4s1q042","section_id":"hsk4s1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. “我”租的房子怎么样？","payload":{"options":[{"order":0,"content":"A. 很大，房租很贵","isCorrect":false},{"order":1,"content":"B. 不大，但是很干净","isCorrect":true},{"order":2,"content":"C. 又旧又脏","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s1q043","section_id":"hsk4s1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 房东教“我”做什么？","payload":{"options":[{"order":0,"content":"A. 做饭","isCorrect":false},{"order":1,"content":"B. 扫码付钱","isCorrect":true},{"order":2,"content":"C. 学汉语","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk4s1q044","section_id":"hsk4s1s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. 现在“我”觉得怎么样？","payload":{"options":[{"order":0,"content":"A. 还是不太适应","isCorrect":false},{"order":1,"content":"B. 很想回国","isCorrect":false},{"order":2,"content":"C. 来中国留学是对的","isCorrect":true}]},"question_order":6,"points":1},
  {"id":"hsk4s1q045","section_id":"hsk4s1s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Wǒ shēnqǐngle jiǎng ( xué ) jīn.\n我申请了奖（..........）金。","payload":{"answerKey":"学","pinyinHint":"xué"},"question_order":1,"points":1},
  {"id":"hsk4s1q046","section_id":"hsk4s1s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Zhège fáng ( zū ) bú guì.\n这个房（..........）不贵。","payload":{"answerKey":"租","pinyinHint":"zū"},"question_order":2,"points":1},
  {"id":"hsk4s1q047","section_id":"hsk4s1s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Wǒ wàngle shǒujī de mì ( mǎ ).\n我忘了手机的密（..........）。","payload":{"answerKey":"码","pinyinHint":"mǎ"},"question_order":3,"points":1},
  {"id":"hsk4s1q048","section_id":"hsk4s1s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Xièxie nǐ, ( xīn ) kǔ le!\n谢谢你，（..........）苦了！","payload":{"answerKey":"辛","pinyinHint":"xīn"},"question_order":4,"points":1},
  {"id":"hsk4s1q049","section_id":"hsk4s1s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Wǒmen yào zūn ( zhòng ) biérén.\n我们要尊（..........）别人。","payload":{"answerKey":"重","pinyinHint":"zhòng"},"question_order":5,"points":1},
  {"id":"hsk4s1q050","section_id":"hsk4s1s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 80–120 chữ Hán kể về cuộc sống của bạn khi đến một nơi mới (đi du học, chuyển nhà, đi làm…).\nGợi ý dùng: 随着、不仅……而且……、由于、要是……就……","payload":{"rubric":"Viết đoạn văn khoảng 80–120 chữ Hán kể về cuộc sống khi đến một nơi mới. Khuyến khích dùng 随着、不仅……而且……、由于、要是……就…….\n\nBài viết mẫu trong tài liệu (tham khảo): 去年我搬到了一个新城市工作。刚来的时候，我很不适应这里的生活。由于不熟悉周围的环境，我常常找不到路。不过，房东和同事都很热情，他们不仅帮我找到了合适的房子，而且常常带我去吃好吃的菜。随着时间的过去，我慢慢熟悉了这里。现在我觉得这里的生活很方便，要是有时间，我就去周围的地方走走。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk4stage1assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 4 Chặng 1 seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk4stage1assessment20261218'
  ) <> 50 THEN
    RAISE EXCEPTION 'HSK 4 Chặng 1 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk4s1s01', 20),
      ('hsk4s1s02', 8),
      ('hsk4s1s03', 5),
      ('hsk4s1s04', 5),
      ('hsk4s1s05', 6),
      ('hsk4s1s06', 5),
      ('hsk4s1s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 4 Chặng 1 seed has an unexpected question distribution';
  END IF;
END
$verify$;
