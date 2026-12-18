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
    WHERE "id" = 'hsk4stage4assessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề kiểm tra HSK 4 – Chặng 4 (Bài 16–20)')
  ) THEN
    RAISE EXCEPTION 'HSK 4 Chặng 4 assessment already exists; refusing to duplicate it';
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
    'hsk4stage4assessment20261218',
    v_course_id,
    NULL,
    'Đề kiểm tra HSK 4 – Chặng 4 (Bài 16–20)',
    $description$50 câu · 60 phút. Phạm vi: Bài 16–20 Giáo trình New HSK 4B (新HSK教程4B), kèm kiến thức Bài 1–15 và từ vựng HSK 1–3.

Ngữ pháp: 把+V+了, 并且, 说不定, 却, 你×你的吧, 一A一B, 表扬/批评+tân ngữ+V, 连……也/都……, ……更……, số+tính từ+lượng từ, bị động với 让/叫, 到底, 然而, 不是……就是……, 把+V+bổ ngữ động lượng/thời lượng, 难道, câu hỏi tu từ, ×就×（点儿）吧, 要是……否则……。$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":60,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk4s4s01', 'hsk4stage4assessment20261218', 'Phần 1: Trắc nghiệm', 'Câu 1–20 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk4s4s02', 'hsk4stage4assessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 21–28 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk4s4s03', 'hsk4stage4assessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 29–33 · Giáo viên chấm.', NULL, 3),
  ('hsk4s4s04', 'hsk4stage4assessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 34–38 · Giáo viên chấm.', NULL, 4),
  ('hsk4s4s05', 'hsk4stage4assessment20261218', 'Phần 5: Đọc hiểu', 'Câu 39–44 · Đọc ngữ liệu chung, làm câu đúng/sai và trắc nghiệm.', $stimulus$上个月，我的朋友小王邀请我去杭州玩儿。我们本来打算坐飞机去，没想到航班取消了，我们只好坐火车。火车虽然不如飞机快，却比较便宜，并且可以一边看风景一边聊天。到了杭州以后，我们首先去了西湖。西湖的风景美极了，连平时不爱拍照的小王都拍了很多照片。中午我们吃了一大碗面条，又便宜又好吃。第二天天气不好，不是刮风就是下雨，我们只好在房间里休息。尽管只玩了两天，然而我觉得这次旅行非常有意思。$stimulus$, 5),
  ('hsk4s4s06', 'hsk4stage4assessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 45–49 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk4s4s07', 'hsk4stage4assessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 50 · Bài viết được giáo viên chấm.', NULL, 7);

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
  {"id":"hsk4s4q001","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “鼓励” là:","payload":{"options":[{"order":0,"content":"A. gūlì","isCorrect":false},{"order":1,"content":"B. gǔlí","isCorrect":false},{"order":2,"content":"C. gùlì","isCorrect":false},{"order":3,"content":"D. gǔlì","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk4s4q002","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. 因为下大雨，今天的比赛___了。","payload":{"options":[{"order":0,"content":"A. 取得","isCorrect":false},{"order":1,"content":"B. 取消","isCorrect":true},{"order":2,"content":"C. 消失","isCorrect":false},{"order":3,"content":"D. 完成","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk4s4q003","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “chuyến bay”?","payload":{"options":[{"order":0,"content":"A. 航班","isCorrect":true},{"order":1,"content":"B. 机场","isCorrect":false},{"order":2,"content":"C. 飞机","isCorrect":false},{"order":3,"content":"D. 护照","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk4s4q004","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Từ nào có nghĩa là “tắc đường”?","payload":{"options":[{"order":0,"content":"A. 车站","isCorrect":false},{"order":1,"content":"B. 停车","isCorrect":false},{"order":2,"content":"C. 堵车","isCorrect":true},{"order":3,"content":"D. 开车","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s4q005","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. 我把那本旧书卖___。","payload":{"options":[{"order":0,"content":"A. 过","isCorrect":false},{"order":1,"content":"B. 了","isCorrect":true},{"order":2,"content":"C. 着","isCorrect":false},{"order":3,"content":"D. 的","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk4s4q006","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 他会说汉语，___说得很流利。","payload":{"options":[{"order":0,"content":"A. 于是","isCorrect":false},{"order":1,"content":"B. 由于","isCorrect":false},{"order":2,"content":"C. 否则","isCorrect":false},{"order":3,"content":"D. 并且","isCorrect":true}]},"question_order":6,"points":1},
  {"id":"hsk4s4q007","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. 天这么黑，___要下雨了。","payload":{"options":[{"order":0,"content":"A. 说不定","isCorrect":true},{"order":1,"content":"B. 不一定","isCorrect":false},{"order":2,"content":"C. 说不了","isCorrect":false},{"order":3,"content":"D. 一定不","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk4s4q008","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. 他学了很多年汉语，___说得不太好。","payload":{"options":[{"order":0,"content":"A. 就","isCorrect":false},{"order":1,"content":"B. 才","isCorrect":false},{"order":2,"content":"C. 却","isCorrect":true},{"order":3,"content":"D. 也","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk4s4q009","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 你忙___的吧，我自己去就行。","payload":{"options":[{"order":0,"content":"A. 我","isCorrect":false},{"order":1,"content":"B. 他","isCorrect":false},{"order":2,"content":"C. 你","isCorrect":true},{"order":3,"content":"D. 自己","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk4s4q010","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 他们一问___答，聊得很开心。","payload":{"options":[{"order":0,"content":"A. 一","isCorrect":true},{"order":1,"content":"B. 就","isCorrect":false},{"order":2,"content":"C. 又","isCorrect":false},{"order":3,"content":"D. 也","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk4s4q011","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 老师___他上课认真听讲。","payload":{"options":[{"order":0,"content":"A. 鼓掌","isCorrect":false},{"order":1,"content":"B. 告诉","isCorrect":false},{"order":2,"content":"C. 关心","isCorrect":false},{"order":3,"content":"D. 表扬","isCorrect":true}]},"question_order":11,"points":1},
  {"id":"hsk4s4q012","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 他太忙了，___吃饭的时间都没有。","payload":{"options":[{"order":0,"content":"A. 由","isCorrect":false},{"order":1,"content":"B. 连","isCorrect":true},{"order":2,"content":"C. 就","isCorrect":false},{"order":3,"content":"D. 才","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk4s4q013","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. 他饿极了，吃了___碗面条。","payload":{"options":[{"order":0,"content":"A. 一大","isCorrect":true},{"order":1,"content":"B. 大一","isCorrect":false},{"order":2,"content":"C. 一很大","isCorrect":false},{"order":3,"content":"D. 很大一","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk4s4q014","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 我的自行车___人借走了。","payload":{"options":[{"order":0,"content":"A. 把","isCorrect":false},{"order":1,"content":"B. 给了","isCorrect":false},{"order":2,"content":"C. 叫","isCorrect":true},{"order":3,"content":"D. 使","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk4s4q015","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 你___去不去？快决定吧。","payload":{"options":[{"order":0,"content":"A. 到时","isCorrect":false},{"order":1,"content":"B. 到底","isCorrect":true},{"order":2,"content":"C. 终于","isCorrect":false},{"order":3,"content":"D. 最后","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk4s4q016","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 他准备得很认真，___还是没有通过考试。","payload":{"options":[{"order":0,"content":"A. 并且","isCorrect":false},{"order":1,"content":"B. 于是","isCorrect":false},{"order":2,"content":"C. 因此","isCorrect":false},{"order":3,"content":"D. 然而","isCorrect":true}]},"question_order":16,"points":1},
  {"id":"hsk4s4q017","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 周末他___在家看书，___去图书馆。","payload":{"options":[{"order":0,"content":"A. 因为……所以……","isCorrect":false},{"order":1,"content":"B. 只要……就……","isCorrect":false},{"order":2,"content":"C. 虽然……但是……","isCorrect":false},{"order":3,"content":"D. 不是……就是……","isCorrect":true}]},"question_order":17,"points":1},
  {"id":"hsk4s4q018","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 我把这本书看___三遍。","payload":{"options":[{"order":0,"content":"A. 过","isCorrect":false},{"order":1,"content":"B. 了","isCorrect":true},{"order":2,"content":"C. 着","isCorrect":false},{"order":3,"content":"D. 完","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk4s4q019","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 这么简单的问题，___你不知道吗？","payload":{"options":[{"order":0,"content":"A. 难道","isCorrect":true},{"order":1,"content":"B. 到底","isCorrect":false},{"order":2,"content":"C. 究竟","isCorrect":false},{"order":3,"content":"D. 怎么样","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk4s4q020","section_id":"hsk4s4s01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 贵就贵___吧，喜欢就买。","payload":{"options":[{"order":0,"content":"A. 些","isCorrect":false},{"order":1,"content":"B. 一","isCorrect":false},{"order":2,"content":"C. 点儿","isCorrect":true},{"order":3,"content":"D. 的","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk4s4q021","section_id":"hsk4s4s02","question_type":"ORDERING","prompt":"Câu 21. Sắp xếp thành câu: 把 / 我 / 卖了 / 那本书","payload":{"orderedTokens":["我","把","那本书","卖了"]},"question_order":1,"points":1},
  {"id":"hsk4s4q022","section_id":"hsk4s4s02","question_type":"ORDERING","prompt":"Câu 22. Sắp xếp thành câu: 并且 / 他会说汉语 / 很流利 / 说得","payload":{"orderedTokens":["他会说汉语","并且","说得","很流利"]},"question_order":2,"points":1},
  {"id":"hsk4s4q023","section_id":"hsk4s4s02","question_type":"ORDERING","prompt":"Câu 23. Sắp xếp thành câu: 说不定 / 明天 / 下雨 / 会","payload":{"orderedTokens":["明天","说不定","会","下雨"]},"question_order":3,"points":1},
  {"id":"hsk4s4q024","section_id":"hsk4s4s02","question_type":"ORDERING","prompt":"Câu 24. Sắp xếp thành câu: 表扬 / 老师 / 他 / 学习很努力","payload":{"orderedTokens":["老师","表扬","他","学习很努力"]},"question_order":4,"points":1},
  {"id":"hsk4s4q025","section_id":"hsk4s4s02","question_type":"ORDERING","prompt":"Câu 25. Sắp xếp thành câu: 连 / 都 / 他 / 一句汉语 / 不会说","payload":{"orderedTokens":["他","连","一句汉语","都","不会说"]},"question_order":5,"points":1},
  {"id":"hsk4s4q026","section_id":"hsk4s4s02","question_type":"ORDERING","prompt":"Câu 26. Sắp xếp thành câu: 叫 / 我的手机 / 弟弟 / 拿走了","payload":{"orderedTokens":["我的手机","叫","弟弟","拿走了"]},"question_order":6,"points":1},
  {"id":"hsk4s4q027","section_id":"hsk4s4s02","question_type":"ORDERING","prompt":"Câu 27. Sắp xếp thành câu: 不是 / 就是 / 他 / 在图书馆 / 在教室","payload":{"orderedTokens":["他","不是","在图书馆","就是","在教室"]},"question_order":7,"points":1},
  {"id":"hsk4s4q028","section_id":"hsk4s4s02","question_type":"ORDERING","prompt":"Câu 28. Sắp xếp thành câu: 把 / 我 / 这个电影 / 看了 / 两遍","payload":{"orderedTokens":["我","把","这个电影","看了","两遍"]},"question_order":8,"points":1},
  {"id":"hsk4s4q029","section_id":"hsk4s4s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 29. 因为天气不好，航班取消了，说不定我们明天才能走。","payload":{"answerKey":"Vì thời tiết xấu nên chuyến bay bị hủy, không chừng ngày mai chúng ta mới đi được."},"question_order":1,"points":1},
  {"id":"hsk4s4q030","section_id":"hsk4s4s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 30. 你走你的吧，我还要再等一会儿。","payload":{"answerKey":"Bạn cứ đi đi, tôi còn phải đợi thêm một lúc nữa."},"question_order":2,"points":1},
  {"id":"hsk4s4q031","section_id":"hsk4s4s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 31. 互联网使人们的生活更方便了。","payload":{"answerKey":"Internet làm cho cuộc sống của mọi người thuận tiện hơn."},"question_order":3,"points":1},
  {"id":"hsk4s4q032","section_id":"hsk4s4s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 32. 你到底为什么不去参加他的生日晚会？","payload":{"answerKey":"Rốt cuộc tại sao bạn không đi dự tiệc sinh nhật của anh ấy?"},"question_order":4,"points":1},
  {"id":"hsk4s4q033","section_id":"hsk4s4s03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 33. 现在是下班时间，路上一定会堵车，难道你不知道吗？","payload":{"answerKey":"Bây giờ là giờ tan tầm, trên đường chắc chắn sẽ tắc, chẳng lẽ bạn không biết sao?"},"question_order":5,"points":1},
  {"id":"hsk4s4q034","section_id":"hsk4s4s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 34. Mẹ luôn động viên tôi học tiếng Trung.","payload":{"answerKey":"妈妈一直鼓励我学汉语。"},"question_order":1,"points":1},
  {"id":"hsk4s4q035","section_id":"hsk4s4s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 35. Anh ấy nói tiếng Trung rất lưu loát.","payload":{"answerKey":"他汉语说得很流利。"},"question_order":2,"points":1},
  {"id":"hsk4s4q036","section_id":"hsk4s4s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 36. Tôi đã học bài này một tiếng đồng hồ. (dùng 把)","payload":{"answerKey":"我把这课学了一个小时。"},"question_order":3,"points":1},
  {"id":"hsk4s4q037","section_id":"hsk4s4s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 37. Chẳng lẽ bạn không biết anh ấy là nhà văn sao?","payload":{"answerKey":"难道你不知道他是作家吗？"},"question_order":4,"points":1},
  {"id":"hsk4s4q038","section_id":"hsk4s4s04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 38. Nhanh lên, nếu không sẽ không kịp chuyến bay.","payload":{"answerKey":"快点儿，否则就来不及坐飞机了。","acceptedAnswers":["快点儿，要是不快点儿，就赶不上航班了。"]},"question_order":5,"points":1},
  {"id":"hsk4s4q039","section_id":"hsk4s4s05","question_type":"TRUE_FALSE","prompt":"Câu 39. “我们”是坐飞机去杭州的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk4s4q040","section_id":"hsk4s4s05","question_type":"TRUE_FALSE","prompt":"Câu 40. 小王邀请“我”去杭州玩儿。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk4s4q041","section_id":"hsk4s4s05","question_type":"TRUE_FALSE","prompt":"Câu 41. 第二天的天气很好。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk4s4q042","section_id":"hsk4s4s05","question_type":"SINGLE_CHOICE","prompt":"Câu 42. 坐火车有什么好处？","payload":{"options":[{"order":0,"content":"A. 比飞机快","isCorrect":false},{"order":1,"content":"B. 便宜，还能看风景","isCorrect":true},{"order":2,"content":"C. 火车上人很少","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk4s4q043","section_id":"hsk4s4s05","question_type":"SINGLE_CHOICE","prompt":"Câu 43. 小王在西湖做了什么？","payload":{"options":[{"order":0,"content":"A. 拍了很多照片","isCorrect":true},{"order":1,"content":"B. 买了很多东西","isCorrect":false},{"order":2,"content":"C. 一直在休息","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk4s4q044","section_id":"hsk4s4s05","question_type":"SINGLE_CHOICE","prompt":"Câu 44. “我”觉得这次旅行怎么样？","payload":{"options":[{"order":0,"content":"A. 太累了","isCorrect":false},{"order":1,"content":"B. 没意思","isCorrect":false},{"order":2,"content":"C. 很有意思","isCorrect":true}]},"question_order":6,"points":1},
  {"id":"hsk4s4q045","section_id":"hsk4s4s06","question_type":"PINYIN_FILL","prompt":"Câu 45. Lǎoshī cháng ( gǔ ) lì wǒmen.\n老师常（..........）励我们。","payload":{"answerKey":"鼓","pinyinHint":"gǔ"},"question_order":1,"points":1},
  {"id":"hsk4s4q046","section_id":"hsk4s4s06","question_type":"PINYIN_FILL","prompt":"Câu 46. Huìyì ( qǔ ) xiāo le.\n会议（..........）消了。","payload":{"answerKey":"取","pinyinHint":"qǔ"},"question_order":2,"points":1},
  {"id":"hsk4s4q047","section_id":"hsk4s4s06","question_type":"PINYIN_FILL","prompt":"Câu 47. Tā de Hànyǔ hěn ( liú ) lì.\n他的汉语很（..........）利。","payload":{"answerKey":"流","pinyinHint":"liú"},"question_order":3,"points":1},
  {"id":"hsk4s4q048","section_id":"hsk4s4s06","question_type":"PINYIN_FILL","prompt":"Câu 48. Zhège ( háng ) bān wǎndiǎn le.\n这个（..........）班晚点了。","payload":{"answerKey":"航","pinyinHint":"háng"},"question_order":4,"points":1},
  {"id":"hsk4s4q049","section_id":"hsk4s4s06","question_type":"PINYIN_FILL","prompt":"Câu 49. Tā ( yāo ) qǐng wǒ qù tā jiā.\n他（..........）请我去他家。","payload":{"answerKey":"邀","pinyinHint":"yāo"},"question_order":5,"points":1},
  {"id":"hsk4s4q050","section_id":"hsk4s4s07","question_type":"ESSAY","prompt":"Câu 50. Viết một đoạn văn khoảng 80–120 chữ Hán kể về một chuyến du lịch hoặc một trải nghiệm đáng nhớ của bạn.\nGợi ý dùng: 连……都……、不是……就是……、却、说不定、一大碗/一大杯","payload":{"rubric":"Viết đoạn văn khoảng 80–120 chữ Hán về một chuyến du lịch hoặc trải nghiệm đáng nhớ. Khuyến khích dùng 连……都……、不是……就是……、却、说不定、一大碗/一大杯.\n\nBài viết mẫu trong tài liệu (tham khảo): 去年夏天，我和家人一起去海边旅游。出发那天路上堵车，我们差点儿来不及上飞机。到了那儿以后，天气非常热，连晚上都有三十多度。我们每天不是去海边游泳，就是去吃好吃的东西。我本来以为旅游会很累，却觉得特别放松。最后一天，我吃了一大碗面条，味道好极了。我想，明年说不定我们还会再去一次。"},"question_order":1,"points":1}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk4stage4assessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 4 Chặng 4 seed did not create all 7 sections';
  END IF;

  IF (SELECT COUNT(*) FROM "CourseAssessmentQuestion" question JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId" WHERE section."assessmentId" = 'hsk4stage4assessment20261218') <> 50 THEN
    RAISE EXCEPTION 'HSK 4 Chặng 4 seed did not create all 50 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id FROM (VALUES
      ('hsk4s4s01', 20),
      ('hsk4s4s02', 8),
      ('hsk4s4s03', 5),
      ('hsk4s4s04', 5),
      ('hsk4s4s05', 6),
      ('hsk4s4s06', 5),
      ('hsk4s4s07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (SELECT "sectionId", COUNT(*)::INTEGER AS question_count FROM "CourseAssessmentQuestion" GROUP BY "sectionId") actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 4 Chặng 4 seed has an unexpected question distribution';
  END IF;
END
$verify$;
